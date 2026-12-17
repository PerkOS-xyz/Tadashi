import "server-only";
// Real recent trades of the tracked Solana stock tokens, newest first: CoinGecko's, or when it can't answer the ones
// the charts cron keeps from GeckoTerminal (lib/trade-store.ts).
import { tokenTrades } from "@/lib/adapters/coingecko";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { storedTrades } from "@/lib/trade-store";

export interface FlowTrade {
  id: string; // transaction signature
  symbol: string; // e.g. NVDAx
  ticker: string; // e.g. NVDA
  side: "buy" | "sell";
  usd: number;
  at: string; // ISO time
}
export interface Flow { trades: FlowTrade[]; source: "CoinGecko" | "GeckoTerminal" }

const PER_STOCK = 12;
const KEPT_PER_STOCK = 3; // each stock was read at its own minute: without this, the last one read fills the strip

function newest(lists: FlowTrade[][], limit: number): FlowTrade[] {
  const seen = new Set<string>();
  return lists
    .flat()
    .filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}

/** The latest trades across the most-traded version of each stock. Dust under $1 is left out. Empty when nobody has any. */
export async function getOrderFlow(limit = 24): Promise<Flow> {
  const live = await Promise.all(
    SOLANA_STOCKS.map(async ({ ticker, versions: [v] }) => {
      const rows = await tokenTrades(v.mint).catch(() => []);
      return rows.slice(0, PER_STOCK).flatMap((a): FlowTrade[] => {
        const usd = Number(a.volume_in_usd ?? 0);
        if (!a.tx_hash || !a.block_timestamp || !(usd >= 1)) return [];
        return [{ id: `${a.tx_hash}:${v.symbol}`, symbol: v.symbol, ticker, side: a.kind === "buy" ? "buy" : "sell", usd, at: a.block_timestamp }];
      });
    }),
  );
  if (live.some((l) => l.length)) return { trades: newest(live, limit), source: "CoinGecko" };
  const kept = await Promise.all(
    SOLANA_STOCKS.map(async ({ ticker, versions }) => {
      const k = await storedTrades(ticker).catch(() => null);
      const symbol = versions.find((v) => v.mint === k?.mint)?.symbol;
      return k && symbol ? k.trades.slice(0, KEPT_PER_STOCK).map((t): FlowTrade => ({ id: `${t.tx}:${symbol}`, symbol, ticker, side: t.side, usd: t.usd, at: t.at })) : [];
    }),
  );
  return { trades: newest(kept, limit), source: "GeckoTerminal" };
}
