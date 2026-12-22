import "server-only";
// Tadashi's own price history: every 15 minutes the charts cron keeps each stock's price, the median of its tokens with
// enough liquidity. It depends on no chart provider, so charts go on if CoinGecko and GeckoTerminal both stop. The price
// source is the SolanaPriceSource port (Jupiter today).
import type { SolanaPriceSource } from "@/lib/core/types";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { kv } from "@/lib/stores/redis";

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const MIN_LIQUIDITY_USD = 50_000;
type Points = [number, number][];
// Two series per stock: the last day in detail, and 90 days by the hour. Older points are dropped.
const SERIES = {
  "15m": { every: 14 * MIN, window: 25 * HOUR },
  "1h": { every: 59 * MIN, window: 91 * DAY },
} as const;
type Frame = keyof typeof SERIES;
const KEY = (ticker: string, frame: Frame) => `tadashi:own:${frame}:${ticker}`;
const KEEP_S = 120 * 86_400;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Throws if the store doesn't answer: a failed read must never be taken for an empty history and written over. */
async function read(ticker: string, frame: Frame): Promise<Points> {
  const raw = await kv.get(KEY(ticker, frame));
  return raw ? (JSON.parse(raw) as Points) : [];
}

/** One sample of every stock. A stock without a liquid, priced token is skipped: no point is made up. */
export async function recordOwnPrices(source: SolanaPriceSource, now = Date.now()): Promise<number> {
  const prices = await source.prices(SOLANA_STOCKS.flatMap((s) => s.versions.map((v) => v.mint)));
  const done = await Promise.all(SOLANA_STOCKS.map(async (s) => {
    const liquid = s.versions
      .map((v) => prices.get(v.mint))
      .filter((p) => (p?.liquidityUsd ?? 0) >= MIN_LIQUIDITY_USD && (p?.usdPrice ?? 0) > 0)
      .map((p) => p!.usdPrice as number);
    if (!liquid.length) return 0;
    const price = Number(median(liquid).toPrecision(7));
    for (const frame of Object.keys(SERIES) as Frame[]) {
      const points = await read(s.ticker, frame);
      const { every, window } = SERIES[frame];
      if (points.length && now - points[points.length - 1][0] < every) continue;
      await kv.set(KEY(s.ticker, frame), JSON.stringify([...points.filter(([t]) => t >= now - window), [now, price]]), KEEP_S);
    }
    return 1;
  }));
  return done.reduce<number>((a, b) => a + b, 0);
}

/**
 * The kept history for a chart range. Empty until it covers most of the range: a "24 h" move measured over two hours
 * would be a wrong number.
 */
export async function ownSeries(ticker: string, days: 1 | 7 | 30 | 90, now = Date.now()): Promise<Points> {
  const points = (await read(ticker, days === 1 ? "15m" : "1h")).filter(([t]) => t >= now - days * DAY);
  if (points.length < 2) return [];
  return points[points.length - 1][0] - points[0][0] >= days * DAY * 0.8 ? points : [];
}

/** How many stocks have a price of their own from the last `withinMs`, out of all of them: is the backup running? */
export async function ownFresh(withinMs: number, now = Date.now()): Promise<{ fresh: number; of: number }> {
  const last = await Promise.all(SOLANA_STOCKS.map(async (s) => (await read(s.ticker, "15m")).at(-1)?.[0] ?? 0));
  return { fresh: last.filter((t) => now - t <= withinMs).length, of: SOLANA_STOCKS.length };
}
