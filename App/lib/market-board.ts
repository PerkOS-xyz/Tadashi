import "server-only";
// The market board: every tracked stock with its price, move, sparkline and the lowest total cost at $500.
import { coingecko } from "@/lib/adapters/coingecko";
import { marketState, nextOpen } from "@/lib/market/nyse";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

/** Keep about `n` evenly spaced points (always the last one), enough for a sparkline. */
function downsample(points: [number, number][], n: number): [number, number][] {
  if (points.length <= n) return points;
  const step = (points.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => points[Math.round(i * step)]);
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
        coingecko.history(s.rwaId, 1).catch(() => [] as [number, number][]),
        coingecko.history(s.rwaId, 7).catch(() => [] as [number, number][]),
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
  const { status, lastClose } = marketState(now);
  return { asOf: now.toISOString(), market: { status, lastClose: lastClose.toISOString(), nextOpen: nextOpen(now).toISOString() }, rows };
}

export type Board = Awaited<ReturnType<typeof getBoard>>;

/** Full history for the featured chart. */
export async function getSeries(ticker: string, days: 1 | 7 | 30 | 90) {
  const s = SOLANA_STOCKS.find((x) => x.ticker === ticker);
  if (!s) return [];
  return downsample(await coingecko.history(s.rwaId, days), 160);
}
