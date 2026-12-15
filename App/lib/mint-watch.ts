// The watch on the 36 stock tokens: every hour Tadashi reads each mint fresh, compares it with the last reading, and
// records what changed. Pure: the reading and the storage are passed in, so this is tested without a network.
import type { MintControls } from "@/lib/core/types";

/** What a mint says, the fields that matter to a holder. */
export interface MintState {
  freeze: boolean;
  move: boolean;
  pause: boolean;
  paused: boolean;
  frozenByDefault: boolean;
  hook: boolean;
  multiplier: number | null;
}
export type MintField = keyof MintState;

export const stateOf = (c: MintControls): MintState => ({
  freeze: c.canFreeze,
  move: c.canMoveAnyBalance,
  pause: c.canPause,
  paused: c.paused,
  frozenByDefault: c.frozenByDefault,
  hook: c.transferHookActive,
  multiplier: c.balanceMultiplier ?? null,
});

export interface MintChange {
  at: string;
  mint: string;
  ticker: string;
  symbol: string;
  issuer: string;
  field: MintField;
  from: boolean | number | null;
  to: boolean | number | null;
}

const FIELDS: MintField[] = ["paused", "frozenByDefault", "move", "freeze", "pause", "hook", "multiplier"];

/** The fields that differ between two readings of the same mint. */
export function diffMintStates(prev: MintState, next: MintState): { field: MintField; from: boolean | number | null; to: boolean | number | null }[] {
  const out: { field: MintField; from: boolean | number | null; to: boolean | number | null }[] = [];
  for (const field of FIELDS) {
    const a = prev[field], b = next[field];
    if (field === "multiplier") {
      const x = (a as number | null) ?? 1, y = (b as number | null) ?? 1;
      if (Math.abs(x - y) > 1e-7) out.push({ field, from: a, to: b });
    } else if (a !== b) {
      out.push({ field, from: a, to: b });
    }
  }
  return out;
}

export interface WatchedToken { mint: string; ticker: string; symbol: string; issuer: string }
export interface WatchStore {
  getState(mint: string): Promise<MintState | null>;
  setState(mint: string, s: MintState, at: string): Promise<void>;
  addChange(c: MintChange): Promise<void>;
  markSince(at: string): Promise<void>;
}

/**
 * One pass of the watch. A mint that could not be read is skipped: an unread mint is never a change. The first reading
 * of a mint is the baseline, not a change.
 */
export async function runWatch(tokens: WatchedToken[], read: (mint: string) => Promise<MintControls | null>, store: WatchStore, now: Date) {
  const at = now.toISOString();
  let readOk = 0, unread = 0, baseline = 0;
  const changes: MintChange[] = [];
  for (const t of tokens) {
    const c = await read(t.mint).catch(() => null);
    if (!c) { unread++; continue; }
    readOk++;
    const next = stateOf(c);
    const prev = await store.getState(t.mint);
    if (!prev) baseline++;
    else for (const d of diffMintStates(prev, next)) {
      const change: MintChange = { at, mint: t.mint, ticker: t.ticker, symbol: t.symbol, issuer: t.issuer, ...d };
      await store.addChange(change);
      changes.push(change);
    }
    await store.setState(t.mint, next, at);
  }
  if (readOk) await store.markSince(at);
  return { at, read: readOk, unread, baseline, changes };
}

/** Changes, newest first, filtered by date and by mint. Broken records are skipped. */
export function filterChanges(raw: string[], o: { since?: Date | null; mints?: Set<string> | null; limit?: number } = {}): MintChange[] {
  const out: MintChange[] = [];
  for (const r of raw) {
    try {
      const c = JSON.parse(r) as MintChange;
      if (typeof c?.at !== "string" || typeof c.mint !== "string") continue;
      if (o.since && Date.parse(c.at) < o.since.getTime()) continue;
      if (o.mints && !o.mints.has(c.mint)) continue;
      out.push(c);
    } catch { /* skip */ }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, o.limit ?? 200);
}
