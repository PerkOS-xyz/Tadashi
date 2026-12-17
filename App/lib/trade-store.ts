import "server-only";
// Recent trades kept in Redis, read by the charts cron from GeckoTerminal with the time the charts leave free. Used when
// CoinGecko can't answer. Pages only read what is kept, and nothing older than two hours is shown as recent.
import { poolTrades, RateLimited, type PoolTrade } from "@/lib/adapters/geckoterminal";
import { GAP_MS, poolOf } from "@/lib/chart-store";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { kv } from "@/lib/stores/redis";

const MIN = 60_000;
const EVERY = 25 * MIN;
const RECENT_MS = 120 * MIN;
const PER_STOCK = 12;
const KEY = (ticker: string) => `tadashi:gt:trades:${ticker}`;

interface Kept { at: number; mint: string; trades: PoolTrade[] }
async function read(ticker: string): Promise<Kept | null> {
  const raw = await kv.get(KEY(ticker)).catch(() => null);
  if (!raw) return null;
  try { return JSON.parse(raw) as Kept; } catch { return null; }
}

/** The kept trades of one stock's deepest pool, newest first. */
export async function storedTrades(ticker: string, now = Date.now()): Promise<{ mint: string; trades: PoolTrade[] } | null> {
  const k = await read(ticker);
  return k ? { mint: k.mint, trades: k.trades.filter((t) => now - Date.parse(t.at) < RECENT_MS) } : null;
}

/** Reads the stocks most overdue, one call at a time, until `budgetMs` is spent. Stops at the first 429. */
export async function refreshTrades(budgetMs: number, now = Date.now): Promise<{ calls: number; limited: boolean }> {
  const start = now();
  let calls = 0;
  const all = await Promise.all(SOLANA_STOCKS.map(async (s) => ({ ticker: s.ticker, at: (await read(s.ticker))?.at ?? 0 })));
  for (const { ticker } of all.filter((s) => now() - s.at >= EVERY).sort((a, b) => a.at - b.at)) {
    if (now() - start + GAP_MS + 5_000 > budgetMs) break;
    const pool = await poolOf(ticker); // found by the charts; a stock without one waits for them
    if (!pool) continue;
    await new Promise((r) => setTimeout(r, GAP_MS));
    calls++;
    try {
      const trades = (await poolTrades(pool.pool, pool.mint)).slice(0, PER_STOCK);
      await kv.set(KEY(ticker), JSON.stringify({ at: now(), mint: pool.mint, trades } satisfies Kept), 3 * 3600);
    } catch (err) {
      if (err instanceof RateLimited) return { calls, limited: true };
      // One pool that can't be read doesn't stop the others.
    }
  }
  return { calls, limited: false };
}
