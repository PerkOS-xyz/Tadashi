import "server-only";
// CoinGecko adapter for TokenizedStockSource. Server-only: reads COINGECKO_API_KEY.
// Replaceable: nothing outside lib/adapters imports this file's response shapes.
import { cacheLife } from "next/cache";
import type { StockVersion, TokenizedStockSource } from "@/lib/core/types";
import { breaker } from "@/lib/breaker";
import { spend } from "@/lib/meter";
import { shared, type Policy } from "@/lib/shared-cache";
import { kv } from "@/lib/stores/redis";

const BASE = "https://pro-api.coingecko.com/api/v3";

// After a 429 (per-minute limit, or the month's credits used up), the whole app leaves CoinGecko alone for ten minutes and
// then one call tries again (lib/breaker.ts). Meanwhile pages go straight to the shared cache or Tadashi's own prices.
const pause = breaker(kv, "coingecko");
const label = (path: string) => path.split("?")[0].replace(/^(rwas|coins)\/(?!markets)[^/]+/, "$1/{id}").replace(/^onchain\/.*\/trades$/, "onchain/trades");

async function cg<T>(path: string): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("COINGECKO_API_KEY is not set");
  if (!(await pause.may())) throw new Error(`CoinGecko paused after a 429 (${path.split("?")[0]})`);
  // Counted, and stopped at the budget (lib/meter.ts): every caller already has a fallback for when this throws.
  const res = await spend("coingecko", label(path), 1, () =>
    fetch(`${BASE}/${path}`, { headers: { "x-cg-pro-api-key": key, accept: "application/json" } }));
  if (res.status === 429) await pause.refused();
  else if (res.ok) await pause.answered();
  if (!res.ok) throw new Error(`CoinGecko ${res.status} on ${path.split("?")[0]}`);
  return res.json() as Promise<T>;
}

// Every read goes through a cache all server instances share (Redis): CoinGecko is called once per period for the whole
// app, so its monthly credits don't depend on traffic. Each instance also keeps a value for a minute ("use cache").
//   versions and their prices: 5 min · the stock's token list: 1 day · 24 h charts: 10 min · longer charts: 1 h
//   one token's 24 h history: 30 min · a past price: kept (it doesn't change)
const MIN = 60, HOUR = 3600, DAY = 86_400;
const P = {
  rwa: { fresh: DAY, keep: 7 * DAY },
  markets: { fresh: 5 * MIN, keep: 30 * MIN },
  history1: { fresh: 10 * MIN, keep: 6 * HOUR },
  historyLong: { fresh: HOUR, keep: 2 * DAY },
  tokenHistory: { fresh: 30 * MIN, keep: 6 * HOUR },
  priceAt: { fresh: 30 * DAY, keep: 30 * DAY },
  trades: { fresh: 5 * MIN, keep: 30 * MIN },
} satisfies Record<string, Policy>;
const once = <T>(key: string, policy: Policy, fetcher: () => Promise<T>) => shared(kv, `tadashi:cg:${key}`, { retry: 120, ...policy }, fetcher);

interface CgRwa {
  name: string;
  symbol: string;
  tokens?: { id: string; symbol: string; platforms?: Record<string, string>; issuer_details?: { name?: string } }[];
}
interface CgMarket { id: string; current_price: number | null; total_volume: number | null }

async function listVersions(rwaId: string) {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  const rwa = await once(`rwa:${rwaId}`, P.rwa, () => cg<CgRwa>(`rwas/${encodeURIComponent(rwaId)}?tokens=true`));
  const tokens = rwa.tokens ?? [];
  const ids = tokens.map((t) => t.id).join(",");
  const markets = ids ? await once(`markets:${rwaId}`, P.markets, () => cg<CgMarket[]>(`coins/markets?vs_currency=usd&ids=${ids}&per_page=250`)) : [];
  const byId = new Map(markets.map((m) => [m.id, m]));
  const versions: StockVersion[] = tokens.map((t) => ({
    coinId: t.id,
    symbol: t.symbol.toUpperCase(),
    issuer: t.issuer_details?.name ?? "Unknown issuer",
    mint: t.platforms?.solana || null,
    priceUsd: byId.get(t.id)?.current_price ?? null,
    volume24hUsd: byId.get(t.id)?.total_volume ?? null,
  }));
  return { name: rwa.name, symbol: rwa.symbol.toUpperCase(), versions };
}

/** Token price at (or just before) a past instant. Past prices don't change, so cache long. */
async function priceAt(coinId: string, atUnix: number): Promise<number | null> {
  "use cache";
  cacheLife("max");
  const data = await once(`priceat:${coinId}:${atUnix}`, P.priceAt, () =>
    cg<{ prices: [number, number][] }>(`coins/${encodeURIComponent(coinId)}/market_chart/range?vs_currency=usd&from=${atUnix - 1800}&to=${atUnix + 1800}`),
  );
  // Nearest sample to the instant, within 15 minutes.
  let best: [number, number] | null = null;
  for (const p of data.prices) if (!best || Math.abs(p[0] - atUnix * 1000) < Math.abs(best[0] - atUnix * 1000)) best = p;
  return best && Math.abs(best[0] - atUnix * 1000) <= 900_000 ? best[1] : null;
}

/** Aggregate tokenized price history (5-minute points for 1 day, hourly up to 90 days). */
async function history(rwaId: string, days: 1 | 7 | 30 | 90): Promise<[number, number][]> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  const d = await once(`history:${rwaId}:${days}`, days === 1 ? P.history1 : P.historyLong, () =>
    cg<{ tokenized_prices?: [number, number][] }>(`rwas/${encodeURIComponent(rwaId)}/market_chart?vs_currency=usd&days=${days}`),
  );
  return d.tokenized_prices ?? [];
}

/** Price history of one tokenized version (5-minute points for 1 day). */
async function tokenHistory(coinId: string, days: 1 | 7): Promise<[number, number][]> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  const d = await once(`tokenhistory:${coinId}:${days}`, P.tokenHistory, () =>
    cg<{ prices?: [number, number][] }>(`coins/${encodeURIComponent(coinId)}/market_chart?vs_currency=usd&days=${days}`),
  );
  return d.prices ?? [];
}

export interface DexTrade { kind?: string; volume_in_usd?: string; block_timestamp?: string; tx_hash?: string }

/** The latest trades of a token on Solana's exchanges: a "what is moving" strip, not a ticker, so every 5 minutes is enough. */
export async function tokenTrades(mint: string): Promise<DexTrade[]> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  const rows = await once(`trades:${mint}`, P.trades, async () => (await cg<{ data?: { attributes: DexTrade }[] }>(`onchain/networks/solana/tokens/${mint}/trades`)).data ?? []);
  return rows.map((r) => r.attributes);
}

/** For the health check: is it answering? Through the same pause, so asking for health never adds refused calls. */
export async function coingeckoPing(): Promise<number> {
  try {
    await cg<unknown>("ping");
    return 200;
  } catch (e) {
    const status = /CoinGecko (\d{3})/.exec(e instanceof Error ? e.message : "")?.[1];
    if (status) return Number(status);
    if (e instanceof Error && e.message.startsWith("CoinGecko paused")) return 429;
    throw e;
  }
}

export const coingecko: TokenizedStockSource = { name: "coingecko", listVersions, priceAt, history, tokenHistory };
