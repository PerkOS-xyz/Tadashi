import "server-only";
// CoinGecko adapter for TokenizedStockSource. Server-only: reads COINGECKO_API_KEY.
// Replaceable: nothing outside lib/adapters imports this file's response shapes.
import { cacheLife } from "next/cache";
import type { StockVersion, TokenizedStockSource } from "@/lib/core/types";

const BASE = "https://pro-api.coingecko.com/api/v3";

// After a 429 (per-minute limit, or the month's credits used up), CoinGecko is left alone for a while on this server
// instance: every page goes straight to Tadashi's own prices instead of waiting for another refusal first.
const PAUSE_MS = 10 * 60_000;
let pausedUntil = 0;

async function cg<T>(path: string): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("COINGECKO_API_KEY is not set");
  if (Date.now() < pausedUntil) throw new Error(`CoinGecko paused after a 429 (${path.split("?")[0]})`);
  const res = await fetch(`${BASE}/${path}`, { headers: { "x-cg-pro-api-key": key, accept: "application/json" } });
  if (res.status === 429) pausedUntil = Date.now() + PAUSE_MS;
  if (!res.ok) throw new Error(`CoinGecko ${res.status} on ${path.split("?")[0]}`);
  return res.json() as Promise<T>;
}

interface CgRwa {
  name: string;
  symbol: string;
  tokens?: { id: string; symbol: string; platforms?: Record<string, string>; issuer_details?: { name?: string } }[];
}
interface CgMarket { id: string; current_price: number | null; total_volume: number | null }

// Cache times are set by what each read is for, to keep within the plan's monthly credits: the versions and their
// prices change by the minute, the charts don't need to.
async function listVersions(rwaId: string) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 120, expire: 900 });
  const rwa = await cg<CgRwa>(`rwas/${encodeURIComponent(rwaId)}?tokens=true`);
  const tokens = rwa.tokens ?? [];
  const ids = tokens.map((t) => t.id).join(",");
  const markets = ids ? await cg<CgMarket[]>(`coins/markets?vs_currency=usd&ids=${ids}&per_page=250`) : [];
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
  const data = await cg<{ prices: [number, number][] }>(
    `coins/${encodeURIComponent(coinId)}/market_chart/range?vs_currency=usd&from=${atUnix - 1800}&to=${atUnix + 1800}`,
  );
  // Nearest sample to the instant, within 15 minutes.
  let best: [number, number] | null = null;
  for (const p of data.prices) if (!best || Math.abs(p[0] - atUnix * 1000) < Math.abs(best[0] - atUnix * 1000)) best = p;
  return best && Math.abs(best[0] - atUnix * 1000) <= 900_000 ? best[1] : null;
}

/** Aggregate tokenized price history (5-minute points for 1 day, hourly up to 90 days). */
async function history(rwaId: string, days: 1 | 7 | 30 | 90): Promise<[number, number][]> {
  "use cache";
  if (days === 1) cacheLife({ stale: 300, revalidate: 600, expire: 3600 });
  else cacheLife("hours");
  const d = await cg<{ tokenized_prices?: [number, number][] }>(`rwas/${encodeURIComponent(rwaId)}/market_chart?vs_currency=usd&days=${days}`);
  return d.tokenized_prices ?? [];
}

/** Price history of one tokenized version (5-minute points for 1 day). */
async function tokenHistory(coinId: string, days: 1 | 7): Promise<[number, number][]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 3600 });
  const d = await cg<{ prices?: [number, number][] }>(`coins/${encodeURIComponent(coinId)}/market_chart?vs_currency=usd&days=${days}`);
  return d.prices ?? [];
}

export const coingecko: TokenizedStockSource = { name: "coingecko", listVersions, priceAt, history, tokenHistory };
