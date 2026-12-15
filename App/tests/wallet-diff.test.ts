import { describe, expect, it } from "vitest";
import { diffSnapshots, parseRemembered, pricedTotal, snapshotOf, type SnapHolding } from "@/lib/wallet-diff";

// What changed in a wallet since the last visit: facts about the issuer's rules and the balances, never the price.
const h = (o: Partial<SnapHolding> = {}): SnapHolding => ({
  mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", symbol: "NVDAx", issuer: "xStocks", ticker: "NVDA",
  amount: 2, valueUsd: 248, powers: { freeze: true, pause: true, move: true }, paused: false, hook: false, multiplier: 1.0028, ...o,
});
const snap = (holdings: SnapHolding[], at = "2026-12-08T15:00:00.000Z") => ({ at, holdings });

describe("what changed in a wallet since the last visit (lib/wallet-diff.ts)", () => {
  it("says nothing changed when the rules and balances are the same, even if the price moved", () => {
    expect(diffSnapshots(snap([h()]), snap([h({ valueUsd: 300 })]))).toEqual([]);
  });

  it("reports a pause, a new or lost power, a transfer hook and an issuer adjustment of balances", () => {
    const changes = diffSnapshots(
      snap([h()]),
      snap([h({ paused: true, hook: true, powers: { freeze: true, pause: true, move: false }, multiplier: 1.0035 })]),
    );
    expect(changes.map((c) => c.kind)).toEqual(["paused", "power", "hook", "multiplier"]);
    expect(changes[1]).toMatchObject({ kind: "power", power: "move", now: false });
    expect(changes[3]).toMatchObject({ kind: "multiplier", from: 1.0028, to: 1.0035 });
  });

  it("reports tokens that arrived, tokens that left, and a different amount", () => {
    const ondo = h({ mint: "gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo", symbol: "NVDAon", issuer: "Ondo Finance" });
    const changes = diffSnapshots(snap([h(), ondo]), snap([h({ amount: 3 }), h({ mint: "TSLA-mint", symbol: "TSLAx", ticker: "TSLA" })]));
    expect(changes.map((c) => c.kind)).toEqual(["new", "gone", "amount"]);
    expect(changes[2]).toMatchObject({ from: 2, to: 3 });
  });

  it("never reports a change from a mint that could not be read on either side", () => {
    expect(diffSnapshots(snap([h()]), snap([h({ powers: null, paused: null, hook: null })]))).toEqual([]);
    expect(diffSnapshots(snap([h({ powers: null, paused: null, hook: null })]), snap([h({ paused: true })]))).toEqual([]);
  });

  it("does not take rounding for a change of amount", () => {
    expect(diffSnapshots(snap([h({ amount: 2 })]), snap([h({ amount: 2.0000000001 })]))).toEqual([]);
  });

  it("keeps only what it compares, and adds up the value that has a price", () => {
    const s = snapshotOf([{ ...h(), extra: "not kept" } as SnapHolding, h({ mint: "m2", valueUsd: null })], new Date("2026-12-15T10:00:00Z"));
    expect(s.at).toBe("2026-12-15T10:00:00.000Z");
    expect(Object.keys(s.holdings[0])).not.toContain("extra");
    expect(pricedTotal(s)).toBe(248);
  });

  it("reads what the browser kept, and ignores anything broken", () => {
    const good = JSON.stringify({ address: "CsVdJ8WH8Q9eHSTRpwtwN3TYApm24QnLKYUMNxJ3DaED", last: snap([h()]) });
    expect(parseRemembered(good)?.address).toBe("CsVdJ8WH8Q9eHSTRpwtwN3TYApm24QnLKYUMNxJ3DaED");
    expect(parseRemembered(JSON.stringify({ address: "not-an-address" }))).toBeNull();
    expect(parseRemembered("{oops")).toBeNull();
    expect(parseRemembered(null)).toBeNull();
    expect(parseRemembered(JSON.stringify({ address: "CsVdJ8WH8Q9eHSTRpwtwN3TYApm24QnLKYUMNxJ3DaED", last: "x" }))?.last).toBeNull();
  });
});
