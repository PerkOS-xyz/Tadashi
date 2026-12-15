// What changed in a wallet since the last time its owner looked: a reading is kept in the browser (nothing on the
// server, no account) and the next reading is compared with it. Facts only. Prices are context, never a change.
// Pure: no browser or server imports, so it is tested directly.

export interface SnapHolding {
  mint: string;
  symbol: string;
  issuer: string;
  ticker: string;
  amount: number | null;
  valueUsd: number | null;
  powers: { freeze: boolean; pause: boolean; move: boolean } | null;
  paused: boolean | null;
  hook: boolean | null;
  multiplier: number | null;
}
export interface Snapshot { at: string; holdings: SnapHolding[] }

export type Change =
  | { kind: "new"; h: SnapHolding }
  | { kind: "gone"; h: SnapHolding }
  | { kind: "amount"; h: SnapHolding; from: number; to: number }
  | { kind: "power"; h: SnapHolding; power: "freeze" | "pause" | "move"; now: boolean }
  | { kind: "paused"; h: SnapHolding; now: boolean }
  | { kind: "hook"; h: SnapHolding; now: boolean }
  | { kind: "multiplier"; h: SnapHolding; from: number; to: number };

export function snapshotOf(holdings: SnapHolding[], at: Date): Snapshot {
  return {
    at: at.toISOString(),
    holdings: holdings.map(({ mint, symbol, issuer, ticker, amount, valueUsd, powers, paused, hook, multiplier }) => ({ mint, symbol, issuer, ticker, amount, valueUsd, powers, paused, hook, multiplier })),
  };
}

const moved = (a: number, b: number) => Math.abs(a - b) > Math.max(1e-9, Math.abs(a) * 1e-7);

/**
 * The changes from `prev` to `next`. A field that could not be read on either side (null) is never reported as a
 * change: an unread mint is not a mint that changed.
 */
export function diffSnapshots(prev: Snapshot, next: Snapshot): Change[] {
  const before = new Map(prev.holdings.map((h) => [h.mint, h]));
  const after = new Map(next.holdings.map((h) => [h.mint, h]));
  const out: Change[] = [];
  for (const h of next.holdings) {
    const p = before.get(h.mint);
    if (!p) { out.push({ kind: "new", h }); continue; }
    if (p.amount != null && h.amount != null && moved(p.amount, h.amount)) out.push({ kind: "amount", h, from: p.amount, to: h.amount });
    if (p.powers && h.powers) {
      for (const power of ["freeze", "move", "pause"] as const) {
        if (p.powers[power] !== h.powers[power]) out.push({ kind: "power", h, power, now: h.powers[power] });
      }
    }
    if (p.paused != null && h.paused != null && p.paused !== h.paused) out.push({ kind: "paused", h, now: h.paused });
    if (p.hook != null && h.hook != null && p.hook !== h.hook) out.push({ kind: "hook", h, now: h.hook });
    const pm = p.multiplier ?? 1, hm = h.multiplier ?? 1;
    if ((p.multiplier != null || h.multiplier != null) && Math.abs(pm - hm) > 1e-7) out.push({ kind: "multiplier", h, from: pm, to: hm });
  }
  for (const p of prev.holdings) if (!after.has(p.mint)) out.push({ kind: "gone", h: p });
  // The issuer's rules first: they are what a holder can't see in their wallet app.
  const order: Record<Change["kind"], number> = { paused: 0, power: 1, hook: 2, multiplier: 3, new: 4, gone: 5, amount: 6 };
  return out.sort((a, b) => order[a.kind] - order[b.kind]);
}

/** The value of the holdings that have a price, for context next to the changes. */
export const pricedTotal = (s: Snapshot) => s.holdings.reduce((sum, h) => sum + (h.valueUsd ?? 0), 0);

// ---- Kept in this browser only. One remembered wallet; nothing is sent anywhere. ----

export const WALLET_KEY = "tadashi:wallet:v1";
export interface Remembered { address: string; last: Snapshot | null }

export function parseRemembered(raw: string | null): Remembered | null {
  if (!raw) return null;
  try {
    const r = JSON.parse(raw) as Remembered;
    if (typeof r?.address !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(r.address)) return null;
    const last = r.last && typeof r.last.at === "string" && Array.isArray(r.last.holdings) ? r.last : null;
    return { address: r.address, last };
  } catch {
    return null;
  }
}
