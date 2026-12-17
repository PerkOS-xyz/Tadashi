import "server-only";
// Chart history kept in Redis, filled by the charts cron (every 15 minutes) from GeckoTerminal. Pages only read it,
// so the number of calls to the data provider is fixed and doesn't grow with visitors. Used when CoinGecko has no
// history to give (for example when its monthly credits run out).
import { closes, deepestPool, RateLimited, type Frame } from "@/lib/adapters/geckoterminal";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { kv } from "@/lib/stores/redis";

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const KEY = (ticker: string, what: string) => `tadashi:gt:${what}:${ticker}`;
// How often each frame is read again, and how long a value is still shown if reading fails.
// The 24 h chart is the last day of the hourly series: two frames per stock keep the calls few.
type Kept = Exclude<Frame, "15m">;
const FRAMES: Kept[] = ["1h", "1d"];
const EVERY: Record<Kept, number> = { "1h": 29 * MIN, "1d": 6 * HOUR };
const KEEP_S: Record<Kept, number> = { "1h": 7 * 86_400, "1d": 14 * 86_400 };
const POOL_EVERY = 7 * DAY;
// The free tier refuses quickly when called often (and Vercel's addresses are shared): one call every 15 seconds.
export const GAP_MS = 15_000;

interface Stored<T> { at: number; data: T }

async function read<T>(key: string): Promise<Stored<T> | null> {
  const raw = await kv.get(key).catch(() => null);
  if (!raw) return null;
  try { return JSON.parse(raw) as Stored<T>; } catch { return null; }
}

/** The pool the charts found for a stock, if they have. */
export const poolOf = async (ticker: string) => (await read<{ pool: string; mint: string }>(KEY(ticker, "pool")))?.data ?? null;

/** Kept history for a chart range; empty if the cron hasn't stored it yet. */
export async function storedSeries(ticker: string, days: 1 | 7 | 30 | 90): Promise<[number, number][]> {
  const frame: Kept = days === 90 ? "1d" : "1h";
  const s = await read<[number, number][]>(KEY(ticker, frame));
  const points = s?.data ?? [];
  if ((days !== 1 && days !== 7) || !points.length) return points;
  const from = points[points.length - 1][0] - days * DAY;
  return points.filter(([t]) => t >= from);
}

/**
 * One run of the charts cron. Reads, one call at a time: each stock's 24 h history when due, and the longer ranges
 * for the stocks most overdue, until `budgetMs` is spent. Stops at the first 429 (the rest waits for the next run).
 */
export async function refreshCharts(budgetMs = 200_000, now = Date.now): Promise<{ calls: number; updated: string[]; limited: boolean }> {
  const start = now();
  const updated: string[] = [];
  let calls = 0;
  const pace = async () => { if (calls > 0) await new Promise((r) => setTimeout(r, GAP_MS)); calls++; };
  const timeLeft = () => now() - start < budgetMs - GAP_MS - 5_000;

  // What's due, most overdue first; the hourly series (also the 24 h chart) before the daily one.
  const jobs: { ticker: string; frame: Kept; late: number }[] = [];
  for (const s of SOLANA_STOCKS) {
    for (const frame of FRAMES) {
      const at = (await read(KEY(s.ticker, frame)))?.at ?? 0;
      const late = now() - at - EVERY[frame];
      if (late >= 0) jobs.push({ ticker: s.ticker, frame, late: late + (frame === "1h" ? 1e12 : 0) });
    }
  }
  jobs.sort((a, b) => b.late - a.late);

  try {
    for (const job of jobs) {
      if (!timeLeft()) break;
      const stock = SOLANA_STOCKS.find((s) => s.ticker === job.ticker)!;
      let pool = await read<{ pool: string; mint: string }>(KEY(job.ticker, "pool"));
      if (!pool || now() - pool.at > POOL_EVERY) {
        await pace();
        const found = await deepestPool(stock.versions.map((v) => v.mint));
        if (found) {
          pool = { at: now(), data: found };
          await kv.setForever(KEY(job.ticker, "pool"), JSON.stringify(pool));
        }
        if (!pool || !timeLeft()) continue;
      }
      await pace();
      const points = await closes(pool.data.pool, pool.data.mint, job.frame);
      if (points.length > 1) {
        await kv.set(KEY(job.ticker, job.frame), JSON.stringify({ at: now(), data: points }), KEEP_S[job.frame]);
        updated.push(`${job.ticker}:${job.frame}`);
      }
    }
  } catch (err) {
    if (err instanceof RateLimited) return { calls, updated, limited: true };
    throw err;
  }
  return { calls, updated, limited: false };
}
