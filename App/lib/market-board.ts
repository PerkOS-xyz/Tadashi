import "server-only";
// The market board: every tracked stock with its price, move, sparkline and the lowest total cost at $500.
import { coingecko } from "@/lib/adapters/coingecko";
import { storedSeries } from "@/lib/chart-store";
import { ownSeries } from "@/lib/own-history";
import { jupiter } from "@/lib/adapters/jupiter";
import { marketState, nextOpen } from "@/lib/market/nyse";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

/** Keep about `n` evenly spaced points (always the last one), enough for a sparkline. */
function downsample(points: [number, number][], n: number): [number, number][] {
  if (points.length <= n) return points;
  const step = (points.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => points[Math.round(i * step)]);
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// GeckoTerminal's kept history is read again every 30 minutes (by the hour) or 6 hours (by the day): older than this, it stopped.
const STOPPED_MS = { hourly: 3 * 3_600_000, daily: 48 * 3_600_000 };

/**
 * CoinGecko's history first; when it has none (no credits, down), the history the charts cron keeps (GeckoTerminal);
 * and if that one stopped too, the prices Tadashi keeps itself (lib/own-history.ts).
 */
async function history(rwaId: string, ticker: string, days: 1 | 7 | 30 | 90): Promise<[number, number][]> {
  const cg = await coingecko.history(rwaId, days).catch(() => [] as [number, number][]);
  if (cg.length > 1) return cg;
  const kept = await storedSeries(ticker, days).catch(() => [] as [number, number][]);
  if (kept.length > 1 && Date.now() - kept[kept.length - 1][0] < (days === 90 ? STOPPED_MS.daily : STOPPED_MS.hourly)) return kept;
  const own = await ownSeries(ticker, days).catch(() => [] as [number, number][]);
  return own.length > 1 ? own : kept;
}

export interface BoardRow {
  ticker: string;
  name: string;
  price: number | null;
  change24hPct: number | null;
  spark: [number, number][]; // last 24 hours (7 days if missing)
  versions: number;
}

export async function getBoard(now: Date) {
  // Prices and moves only: the cost at your amount lives on the compare page, so there is one truth.
  const rows = await Promise.all(
    SOLANA_STOCKS.map(async (s): Promise<BoardRow> => {
      const [day, week] = await Promise.all([
        history(s.rwaId, s.ticker, 1),
        history(s.rwaId, s.ticker, 7),
      ]);
      const last = day.at(-1)?.[1] ?? week.at(-1)?.[1] ?? null;
      const first = day[0]?.[1] ?? null;
      return {
        ticker: s.ticker,
        name: s.name,
        price: last,
        change24hPct: last && first ? (last / first - 1) * 100 : null,
        // Same window as the % shown next to it (24h), so color and number never disagree.
        spark: downsample(day.length > 1 ? day : week, 48),
        versions: s.versions.length,
      };
    }),
  );
  // CoinGecko didn't answer for some stocks: their price is the median of their tokens on Jupiter. No move or sparkline then.
  const missing = rows.filter((r) => r.price == null);
  if (missing.length) {
    const stocks = SOLANA_STOCKS.filter((s) => missing.some((r) => r.ticker === s.ticker));
    const prices = await jupiter.prices(stocks.flatMap((s) => s.versions.map((v) => v.mint))).catch(() => null);
    if (prices) {
      for (const r of missing) {
        const s = stocks.find((x) => x.ticker === r.ticker)!;
        r.price = median(s.versions.map((v) => prices.get(v.mint)?.usdPrice).filter((p): p is number => p != null && p > 0));
      }
    }
  }
  const { status, lastClose } = marketState(now);
  return { asOf: now.toISOString(), market: { status, lastClose: lastClose.toISOString(), nextOpen: nextOpen(now).toISOString() }, rows };
}

export type Board = Awaited<ReturnType<typeof getBoard>>;

/** Full history for the featured chart. Empty when CoinGecko can't answer: the chart then says so instead of waiting. */
export async function getSeries(ticker: string, days: 1 | 7 | 30 | 90) {
  const s = SOLANA_STOCKS.find((x) => x.ticker === ticker);
  if (!s) return [];
  return downsample(await history(s.rwaId, s.ticker, days), 160);
}
