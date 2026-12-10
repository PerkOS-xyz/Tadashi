import "server-only";
// Takes one sample of every Solana version around today's NYSE close.
// Runs every 5 minutes from the scheduler; only acts inside the close window.
import type { SnapshotStore, SolanaPriceSource } from "@/lib/core/types";
import { isTradingDay, nyDate, sessionOf } from "@/lib/market/nyse";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

const BEFORE_MIN = 30; // start sampling 30 minutes before the close
const AFTER_MIN = 15; // and keep going 15 minutes after it

export function inCloseWindow(now: Date): { inside: boolean; day: string; close: Date | null } {
  const day = nyDate(now);
  if (!isTradingDay(day)) return { inside: false, day, close: null };
  const { close } = sessionOf(day);
  const t = now.getTime(), c = close.getTime();
  return { inside: t >= c - BEFORE_MIN * 60_000 && t <= c + AFTER_MIN * 60_000, day, close };
}

export async function takeCloseSnapshot(source: SolanaPriceSource, store: SnapshotStore | null, now: Date, force = false) {
  const w = inCloseWindow(now);
  if (!w.inside && !force) return { skipped: true, reason: "outside the close window", day: w.day };

  const mints = SOLANA_STOCKS.flatMap((s) => s.versions.map((v) => v.mint));
  const prices = await source.prices(mints);
  const samples = SOLANA_STOCKS.flatMap((s) =>
    s.versions.map((v) => ({ ticker: s.ticker, mint: v.mint, ...prices.get(v.mint) })),
  );
  const record = {
    at: now.toISOString(),
    close: w.close?.toISOString() ?? null,
    minutesToClose: w.close ? Math.round((w.close.getTime() - now.getTime()) / 60_000) : null,
    source: source.name,
    forced: force && !w.inside,
    samples,
  };
  if (store) await store.append(w.day, record);
  return { skipped: false, stored: Boolean(store), store: store?.name ?? null, day: w.day, count: samples.length, priced: samples.filter((s) => s.usdPrice != null).length };
}
