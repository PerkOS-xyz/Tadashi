import "server-only";
// Real recent trades of the tracked Solana stock tokens (CoinGecko onchain DEX trades), newest first.
import { cacheLife } from "next/cache";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { spend } from "@/lib/meter";
import { shared } from "@/lib/shared-cache";
import { kv } from "@/lib/stores/redis";

export interface FlowTrade {
  id: string; // transaction signature
  symbol: string; // e.g. NVDAx
  ticker: string; // e.g. NVDA
  side: "buy" | "sell";
  usd: number;
  at: string; // ISO time
}

interface CgTrade {
  attributes: { kind?: string; volume_in_usd?: string; block_timestamp?: string; tx_hash?: string };
}

async function tradesOf(mint: string): Promise<CgTrade[]> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return [];
  // Trades are a "what is moving" strip, not a ticker: read once every 5 minutes for the whole app (shared in Redis).
  return shared(kv, `tadashi:cg:trades:${mint}`, { fresh: 300, keep: 1800 }, async () => {
    const res = await spend("coingecko", "onchain/trades", 1, () => fetch(`https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/${mint}/trades`, {
      headers: { "x-cg-pro-api-key": key, accept: "application/json" },
    }));
    if (!res.ok) throw new Error(`CoinGecko trades ${res.status}`);
    return ((await res.json()).data ?? []) as CgTrade[];
  });
}

/** The latest trades across the most-traded version of each stock. Dust under $1 is left out. */
export async function getOrderFlow(limit = 24): Promise<FlowTrade[]> {
  const picks = SOLANA_STOCKS.map((s) => ({ ticker: s.ticker, v: s.versions[0] }));
  const lists = await Promise.all(
    picks.map(async ({ ticker, v }) => {
      const rows = await tradesOf(v.mint).catch(() => []);
      return rows.slice(0, 12).map((t): FlowTrade | null => {
        const a = t.attributes;
        const usd = Number(a.volume_in_usd ?? 0);
        if (!a.tx_hash || !a.block_timestamp || !(usd >= 1)) return null;
        return { id: `${a.tx_hash}:${v.symbol}`, symbol: v.symbol, ticker, side: a.kind === "buy" ? "buy" : "sell", usd, at: a.block_timestamp };
      });
    }),
  );
  const seen = new Set<string>();
  return lists
    .flat()
    .filter((t): t is FlowTrade => Boolean(t))
    .filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}
