import "server-only";
// The same comparison at the three preset amounts, side by side: what the size of a buy does to its all-in price.
import { AMOUNTS, getCheck, type CheckData } from "@/lib/check";
import type { Pace } from "@/lib/shared-cache";

export interface CurveCell {
  costPerShareUsd: number;
  costGapPct: number | null;
}
export interface CurveRow {
  mint: string;
  symbol: string;
  issuer: string;
  cells: (CurveCell | null)[]; // one per amount, null if no quote at that amount
}

export async function getCurve(ticker: string, now: Date, pace: Pace = "live") {
  // One amount at a time: each check already asks Jupiter for every version at once, and the free key allows ~1 request/s.
  const checks: (CheckData | null)[] = [];
  for (const amount of AMOUNTS) checks.push(await getCheck(ticker, amount, now, pace).catch(() => null));
  const rows = new Map<string, CurveRow>();
  checks.forEach((c, i) => {
    for (const r of c?.rows ?? []) {
      if (!r.mint || !r.quote.available || !r.quote.costPerShareUsd) continue;
      const row = rows.get(r.mint) ?? { mint: r.mint, symbol: r.symbol, issuer: r.issuer, cells: AMOUNTS.map(() => null) };
      row.cells[i] = { costPerShareUsd: r.quote.costPerShareUsd, costGapPct: r.costGapPct };
      rows.set(r.mint, row);
    }
  });
  const lowest = AMOUNTS.map((_, i) => checks[i]?.best?.mint ?? null);
  const list = [...rows.values()].sort((a, b) => (a.cells[0]?.costPerShareUsd ?? Infinity) - (b.cells[0]?.costPerShareUsd ?? Infinity));
  return { amounts: [...AMOUNTS], rows: list, lowest, hasReference: Boolean(checks.find((c) => c?.reference)) };
}

export type CurveData = Awaited<ReturnType<typeof getCurve>>;
