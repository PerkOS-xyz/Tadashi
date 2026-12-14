import { describe, expect, it } from "vitest";
import { dataChecks, isSuspect, LIMITS } from "@/lib/guard";

const row = (mint: string, cost: number | null, listed: number | null, impact = 0.1, gap: number | null = 0) => ({
  mint,
  priceUsd: listed,
  costGapPct: gap,
  quote: { available: cost != null, costPerShareUsd: cost, priceImpactPct: impact },
});

describe("data checks (lib/guard.ts)", () => {
  it("passes when the tokens agree and match their listed price", () => {
    const g = dataChecks([row("a", 100, 100), row("b", 100.2, 100.1), row("c", 99.9, 100)], "closed");
    expect(g.flags).toEqual({});
    expect(g.checks).toEqual({ peers: "pass", listed: "pass", depth: "pass", close: "na" });
  });

  it("flags one outlier among three without dragging the healthy ones", () => {
    const g = dataChecks([row("a", 68.03, 68.0), row("b", 68.19, 68.1), row("c", 98.72, 67.9, 31.2)], "closed");
    expect(g.flags.a).toBeUndefined();
    expect(g.flags.b).toBeUndefined();
    expect(g.flags.c.map((f) => f.kind).sort()).toEqual(["listed", "peers", "thin"]);
    expect(isSuspect(g.flags.c)).toBe(true);
    expect(g.checks.peers).toBe("warn");
  });

  it("with two tokens, compares each one with the other", () => {
    const g = dataChecks([row("a", 100, 100), row("b", 110, 110)], "closed");
    expect(g.flags.a?.[0].kind).toBe("peers");
    expect(g.flags.b?.[0].kind).toBe("peers");
  });

  it("catches a listed price that is far from the live quote (a bad split, a stale price)", () => {
    const g = dataChecks([row("a", 100, 800), row("b", 100.2, 100)], "open");
    expect(g.flags.a?.map((f) => f.kind)).toEqual(["listed"]);
    expect(g.flags.b).toBeUndefined();
  });

  it("warns about thin depth exactly at the limit", () => {
    expect(dataChecks([row("a", 100, 100, LIMITS.thin)], "closed").checks.depth).toBe("warn");
    expect(dataChecks([row("a", 100, 100, LIMITS.thin - 0.01)], "closed").checks.depth).toBe("pass");
  });

  it("only checks the distance to the close while the market is open", () => {
    const rows = [row("a", 100, 100, 0.1, 6), row("b", 100.1, 100, 0.1, 6.1)];
    expect(dataChecks(rows, "open").checks.close).toBe("warn");
    expect(dataChecks(rows, "closed").checks.close).toBe("na");
    expect(dataChecks(rows, "closed").flags).toEqual({});
  });

  it("ignores tokens without a quote, and says so when nothing can be compared", () => {
    const g = dataChecks([row("a", 100, 100), row("x", null, 100)], "closed");
    expect(g.checks.peers).toBe("na");
    expect(g.checks.depth).toBe("pass");
    const none = dataChecks([row("x", null, 100), row("y", null, null)], "open");
    expect(none.checks).toEqual({ peers: "na", listed: "na", depth: "na", close: "na" });
  });

  it("a thin market alone is not 'suspect': the price is real, just expensive to move", () => {
    const g = dataChecks([row("a", 100, 100, 3), row("b", 100.1, 100)], "closed");
    expect(g.flags.a?.map((f) => f.kind)).toEqual(["thin"]);
    expect(isSuspect(g.flags.a)).toBe(false);
  });
});
