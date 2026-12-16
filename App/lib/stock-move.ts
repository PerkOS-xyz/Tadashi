import "server-only";
// How much a stock usually moves in a day: the median of its daily changes over the kept 90-day history (Redis only,
// no provider call). Used to say when a price sits further from the close than a normal day.
import { storedSeries } from "@/lib/chart-store";

export function typicalMove(closes: number[]): number | null {
  const moves: number[] = [];
  for (let i = 1; i < closes.length; i++) if (closes[i - 1] > 0) moves.push(Math.abs(closes[i] / closes[i - 1] - 1) * 100);
  if (moves.length < 20) return null; // too short to say what's normal
  const s = moves.sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export async function typicalDailyMovePct(ticker: string): Promise<number | null> {
  const points = await storedSeries(ticker, 90).catch(() => []);
  return typicalMove(points.map(([, p]) => p));
}
