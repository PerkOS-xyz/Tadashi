import { describe, expect, it } from "vitest";
import type { MintControls } from "@/lib/core/types";
import { diffMintStates, filterChanges, runWatch, stateOf, type MintChange, type MintState, type WatchStore } from "@/lib/mint-watch";

// The hourly watch on the stock tokens: a first reading is a baseline, a mint that could not be read is never a change.
const c = (o: Partial<MintControls> = {}): MintControls => ({ mint: "m", frozenByDefault: false, paused: false, canFreeze: true, canMoveAnyBalance: true, canPause: true, transferHookActive: false, balanceMultiplier: 1.0028, ...o });
const memory = () => {
  const states = new Map<string, MintState>();
  const changes: MintChange[] = [];
  let since: string | null = null;
  const store: WatchStore = {
    getState: async (m) => states.get(m) ?? null,
    setState: async (m, s) => { states.set(m, s); },
    addChange: async (x) => { changes.push(x); },
    markSince: async (at) => { since ??= at; },
  };
  return { store, changes, states, since: () => since };
};
const tokens = [{ mint: "m1", ticker: "NVDA", symbol: "NVDAx", issuer: "xStocks" }, { mint: "m2", ticker: "NVDA", symbol: "NVDAon", issuer: "Ondo Finance" }];

describe("the watch on the stock tokens (lib/mint-watch.ts)", () => {
  it("finds the fields that changed, and nothing when nothing did", () => {
    expect(diffMintStates(stateOf(c()), stateOf(c()))).toEqual([]);
    expect(diffMintStates(stateOf(c()), stateOf(c({ paused: true, canMoveAnyBalance: false, balanceMultiplier: 1.0035 })))).toEqual([
      { field: "paused", from: false, to: true },
      { field: "move", from: true, to: false },
      { field: "multiplier", from: 1.0028, to: 1.0035 },
    ]);
    expect(diffMintStates(stateOf(c({ balanceMultiplier: null })), stateOf(c({ balanceMultiplier: 1 })))).toEqual([]);
  });

  it("takes the first reading as a baseline, then records each change once, with the token it belongs to", async () => {
    const m = memory();
    const t0 = new Date("2026-12-15T10:23:00Z");
    const first = await runWatch(tokens, async () => c(), m.store, t0);
    expect(first).toMatchObject({ read: 2, unread: 0, baseline: 2 });
    expect(m.changes).toEqual([]);
    expect(m.since()).toBe(t0.toISOString());

    const second = await runWatch(tokens, async (mint) => (mint === "m1" ? c({ paused: true }) : c()), m.store, new Date("2026-12-15T11:23:00Z"));
    expect(second.changes).toEqual([{ at: "2026-12-15T11:23:00.000Z", mint: "m1", ticker: "NVDA", symbol: "NVDAx", issuer: "xStocks", field: "paused", from: false, to: true }]);
    const third = await runWatch(tokens, async (mint) => (mint === "m1" ? c({ paused: true }) : c()), m.store, new Date("2026-12-15T12:23:00Z"));
    expect(third.changes).toEqual([]);
    expect(m.since()).toBe(t0.toISOString());
  });

  it("never records a change for a mint that could not be read", async () => {
    const m = memory();
    await runWatch(tokens, async () => c(), m.store, new Date());
    const r = await runWatch(tokens, async (mint) => { if (mint === "m1") throw new Error("429"); return null; }, m.store, new Date());
    expect(r).toMatchObject({ read: 0, unread: 2, changes: [] });
    expect(m.states.get("m1")).toEqual(stateOf(c()));
  });

  it("lists changes newest first, by date and by token, skipping broken records", () => {
    const rec = (at: string, mint: string) => JSON.stringify({ at, mint, ticker: "NVDA", symbol: "x", issuer: "i", field: "paused", from: false, to: true });
    const raw = [rec("2026-12-10T00:00:00Z", "m1"), "{broken", rec("2026-12-14T00:00:00Z", "m2"), rec("2026-12-12T00:00:00Z", "m1")];
    expect(filterChanges(raw).map((x) => x.at)).toEqual(["2026-12-14T00:00:00Z", "2026-12-12T00:00:00Z", "2026-12-10T00:00:00Z"]);
    expect(filterChanges(raw, { since: new Date("2026-12-11T00:00:00Z") })).toHaveLength(2);
    expect(filterChanges(raw, { mints: new Set(["m1"]) })).toHaveLength(2);
    expect(filterChanges(raw, { limit: 1 })).toHaveLength(1);
  });
});

import { isRestriction, mintChangeText } from "@/lib/mint-watch-text";

describe("a change in a token's rules, in plain words (lib/mint-watch-text.ts)", () => {
  const ch = (field: MintChange["field"], from: boolean | number | null, to: boolean | number | null): MintChange => ({ at: "2026-12-15T11:23:00Z", mint: "m1", ticker: "NVDA", symbol: "NVDAx", issuer: "xStocks", field, from, to });
  it("says each change in Spanish and English", () => {
    expect(mintChangeText("es", ch("paused", false, true))).toBe("las transferencias quedaron en pausa");
    expect(mintChangeText("en", ch("move", false, true))).toBe("the issuer can now move tokens out of any wallet");
    expect(mintChangeText("es", ch("frozenByDefault", false, true))).toContain("solo wallets aprobadas");
    expect(mintChangeText("es", ch("multiplier", 1.0028, 1.0035))).toBe("el emisor ajustó los saldos: de +0,28% a +0,35% desde que salió el token");
    expect(mintChangeText("en", ch("hook", true, false))).toContain("turned off");
  });
  it("says each change in Japanese, with the point as decimal mark", () => {
    expect(mintChangeText("ja", ch("paused", false, true))).toBe("送金が一時停止されました");
    expect(mintChangeText("ja", ch("move", true, false))).toBe("発行体はウォレットからトークンを移動できなくなりました");
    expect(mintChangeText("ja", ch("frozenByDefault", false, true))).toContain("承認済みウォレットのみ");
    expect(mintChangeText("ja", ch("multiplier", 1.0028, 1.0035))).toBe("発行体が残高を調整しました：トークンの発行以来の調整が+0.28%から+0.35%になりました");
    expect(mintChangeText("ja", ch("hook", true, false))).toBe("送金時のルール（transfer hook）が無効になりました");
  });
  it("marks as a restriction only what adds a power or a block", () => {
    expect(isRestriction(ch("paused", false, true))).toBe(true);
    expect(isRestriction(ch("paused", true, false))).toBe(false);
    expect(isRestriction(ch("multiplier", 1, 1.01))).toBe(false);
  });
});
