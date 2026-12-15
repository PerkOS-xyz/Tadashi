import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MintControls, SwapQuote } from "@/lib/core/types";

// The check with its three sources replaced: what CoinGecko lists, what Jupiter quotes, what the mint says on Solana.
const quotes = new Map<string, SwapQuote | "throw">();
const controls = new Map<string, MintControls | null>();
const versions: { coinId: string; symbol: string; issuer: string; mint: string; priceUsd: number | null; volume24hUsd: number | null; gapPct: number | null; tradable: boolean }[] = [];
let market: "open" | "closed" = "closed";

vi.mock("@/lib/adapters/jupiter", () => ({
  jupiterQuotes: {
    name: "mock",
    quoteUsdc: async (mint: string) => {
      const q = quotes.get(mint);
      if (!q || q === "throw") throw new Error("Jupiter swap 429");
      return q;
    },
  },
}));
vi.mock("@/lib/adapters/solana-rpc", () => ({ solanaRpc: { controls: async (mint: string) => controls.get(mint) ?? null } }));
vi.mock("@/lib/adapters/coingecko", () => ({ coingecko: { name: "mock", tokenHistory: async () => [] } }));
vi.mock("@/lib/compare", async () => {
  const { solanaRpc } = await import("@/lib/adapters/solana-rpc");
  const m = {
  getCompare: async (ticker: string) =>
    ticker === "NVDA"
      ? {
          stock: { ticker: "NVDA", name: "Nvidia", rwaId: "nvidia", versions: [] },
          market,
          reference: { priceUsd: 100, closeAt: "2026-12-11T21:00:00.000Z", method: "median-of-tokens-at-close", sampleSize: 3 },
          lastClose: new Date("2026-12-11T21:00:00Z"),
          nextOpen: new Date("2026-12-14T14:30:00Z"),
          versions,
          cheapest: null,
        }
      : null,
};
  return { ...m, compareOnce: m.getCompare, controlsOnce: (mint: string) => solanaRpc.controls(mint) };
});

const { getCheck, parseAmount } = await import("@/lib/check");

const rules = (o: Partial<MintControls> = {}): MintControls => ({ mint: "", frozenByDefault: false, paused: false, canFreeze: true, canMoveAnyBalance: true, canPause: true, transferHookActive: false, ...o });
const quote = (mint: string, cost: number, amountUsd = 500): SwapQuote => ({ mint, amountUsd, available: true, shares: amountUsd / cost, costPerShareUsd: cost, priceImpactPct: 0.05, route: ["pool"], feeBps: 50, tadashiFeeBps: 50 });
const noRoute = (mint: string): SwapQuote => ({ mint, amountUsd: 500, available: false, shares: null, costPerShareUsd: null, priceImpactPct: null, route: [], reason: "no-route" });
const add = (issuer: string, symbol: string, mint: string, listed = 100) => versions.push({ coinId: mint, symbol, issuer, mint, priceUsd: listed, volume24hUsd: 1_000_000, gapPct: 0, tradable: true });

beforeEach(() => {
  quotes.clear();
  controls.clear();
  versions.length = 0;
  market = "closed";
});

describe("the check (lib/check.ts)", () => {
  it("returns null for a stock Tadashi doesn't track", async () => {
    expect(await getCheck("ZZZZ", 500, new Date())).toBeNull();
  });

  it("classifies each token: buyable, approved wallets only, paused, no route, no quote", async () => {
    add("xStocks", "NVDAx", "m-x");
    add("Ondo Finance", "NVDAon", "m-ondo");
    add("Securitize", "NVDA", "m-sec");
    add("Backpack Securities", "NVDA", "m-bp");
    add("Paused Co", "NVDAp", "m-paused");
    add("Slow Co", "NVDAs", "m-slow");
    quotes.set("m-x", quote("m-x", 100.5));
    quotes.set("m-ondo", quote("m-ondo", 100.4));
    quotes.set("m-sec", quote("m-sec", 99)); // a price exists, but a normal wallet can't hold the token
    quotes.set("m-bp", noRoute("m-bp"));
    quotes.set("m-paused", quote("m-paused", 100.2));
    quotes.set("m-slow", "throw");
    controls.set("m-x", rules());
    controls.set("m-ondo", rules({ canMoveAnyBalance: false }));
    controls.set("m-sec", rules({ frozenByDefault: true }));
    controls.set("m-bp", rules());
    controls.set("m-paused", rules({ paused: true }));
    controls.set("m-slow", rules());

    const c = (await getCheck("NVDA", 500, new Date()))!;
    const why = Object.fromEntries(c.summary.tokens.map((t) => [t.symbol + "/" + t.issuer.split(" ")[0], t.buyable ? "buyable" : t.why]));
    expect(why).toEqual({
      "NVDAx/xStocks": "buyable",
      "NVDAon/Ondo": "buyable",
      "NVDA/Securitize": "approval",
      "NVDA/Backpack": "no-route",
      "NVDAp/Paused": "paused",
      "NVDAs/Slow": "error",
    });
    // The lowest among the ones that can be bought; never the blocked one, even though its quote was lower.
    expect(c.best?.symbol).toBe("NVDAon");
    expect(c.summary.best).toMatchObject({ issuer: "Ondo Finance", costPerShareUsd: 100.4 });
    expect(c.summary.best!.gapPct).toBeCloseTo(0.4, 6);
    expect(c.rows.find((r) => r.mint === "m-sec")!.quote.available).toBe(false);
    expect(c.rows.find((r) => r.mint === "m-sec")!.costGapPct).toBeNull();
  });

  it("calls two tokens a tie when the difference is under $0.25 or 0.1% of the amount", async () => {
    add("xStocks", "NVDAx", "m-x");
    add("Ondo Finance", "NVDAon", "m-ondo");
    quotes.set("m-x", quote("m-x", 100.02));
    quotes.set("m-ondo", quote("m-ondo", 100));
    controls.set("m-x", rules());
    controls.set("m-ondo", rules());
    const c = (await getCheck("NVDA", 500, new Date()))!;
    expect(c.ties.map((t) => t.row.symbol)).toEqual(["NVDAx"]);
    expect(c.summary.spreadUsd).toBeCloseTo(0.1, 6);
  });

  it("does not call it a tie when the difference is real", async () => {
    add("xStocks", "NVDAx", "m-x");
    add("Ondo Finance", "NVDAon", "m-ondo");
    quotes.set("m-x", quote("m-x", 102));
    quotes.set("m-ondo", quote("m-ondo", 100));
    controls.set("m-x", rules());
    controls.set("m-ondo", rules());
    const c = (await getCheck("NVDA", 500, new Date()))!;
    expect(c.ties).toEqual([]);
    expect(c.runnersUp[0].extraUsd).toBeCloseTo(10, 6);
  });

  it("when Jupiter answers nothing, the state is 'unknown', not 'can't buy'", async () => {
    add("xStocks", "NVDAx", "m-x");
    add("Ondo Finance", "NVDAon", "m-ondo");
    quotes.set("m-x", "throw");
    quotes.set("m-ondo", "throw");
    controls.set("m-x", rules());
    controls.set("m-ondo", rules());
    const c = (await getCheck("NVDA", 500, new Date()))!;
    expect(c.best).toBeNull();
    expect(c.summary.tokens.every((t) => t.why === "error")).toBe(true);
    expect(c.guard.checks.peers).toBe("na");
  });

  it("when a token's rules can't be read, it is not counted as buyable, even with a quote", async () => {
    add("xStocks", "NVDAx", "m-x");
    add("Securitize", "NVDA", "m-sec");
    quotes.set("m-x", quote("m-x", 100.5));
    quotes.set("m-sec", quote("m-sec", 99)); // would look like the lowest price if its rules were assumed fine
    controls.set("m-x", rules());
    // m-sec: the Solana read failed, so nothing is known about it
    const c = (await getCheck("NVDA", 500, new Date()))!;
    expect(c.summary.tokens.find((t) => t.issuer === "Securitize")).toMatchObject({ buyable: false, why: "rules", powers: null });
    expect(c.best?.symbol).toBe("NVDAx");
    expect(c.rows.find((r) => r.mint === "m-sec")).toMatchObject({ unread: true, blocked: null });
  });

  it("when no token's rules can be read, the state is 'unknown'", async () => {
    add("xStocks", "NVDAx", "m-x");
    quotes.set("m-x", quote("m-x", 100.5));
    const c = (await getCheck("NVDA", 500, new Date()))!;
    expect(c.best).toBeNull();
    expect(c.summary.tokens[0]).toMatchObject({ buyable: false, why: "rules" });
  });

  it("flags a token whose quote is far from the others", async () => {
    add("xStocks", "NVDAx", "m-x");
    add("Ondo Finance", "NVDAon", "m-ondo");
    add("Backpack Securities", "NVDA", "m-bp");
    quotes.set("m-x", quote("m-x", 100));
    quotes.set("m-ondo", quote("m-ondo", 100.1));
    quotes.set("m-bp", { ...quote("m-bp", 145), priceImpactPct: 31 });
    for (const m of ["m-x", "m-ondo", "m-bp"]) controls.set(m, rules());
    const c = (await getCheck("NVDA", 500, new Date()))!;
    expect(Object.keys(c.guard.flags)).toEqual(["m-bp"]);
    expect(c.guard.flags["m-bp"].map((f) => f.kind).sort()).toEqual(["listed", "peers", "thin"]);
  });
});

describe("the amount (parseAmount)", () => {
  it("defaults to $500 and keeps amounts inside $10 to $100,000", () => {
    expect(parseAmount(undefined)).toEqual({ amount: 500, adjusted: false });
    expect(parseAmount("250")).toEqual({ amount: 250, adjusted: false });
    expect(parseAmount("5")).toEqual({ amount: 5, adjusted: false });
    expect(parseAmount("2")).toEqual({ amount: 2, adjusted: false });
    expect(parseAmount("1")).toEqual({ amount: 2, adjusted: true });
    expect(parseAmount("9999999")).toEqual({ amount: 100_000, adjusted: true });
    expect(parseAmount("abc")).toEqual({ amount: 500, adjusted: true });
    expect(parseAmount(["50", "500"])).toEqual({ amount: 50, adjusted: false });
    expect(parseAmount("99.6")).toEqual({ amount: 100, adjusted: true });
  });
});

describe("the smallest amount", () => {
  it("is the same in the page, the free-text requests, the API description and the docs", async () => {
    const { MIN_AMOUNT } = await import("@/lib/core/inputs");
    const { parseIntent } = await import("@/lib/intent");
    const { openApiSpec } = await import("@/lib/api/openapi");
    const { dict } = await import("@/lib/i18n");
    expect(MIN_AMOUNT).toBe(2);
    expect(parseAmount(String(MIN_AMOUNT))).toEqual({ amount: MIN_AMOUNT, adjusted: false });
    expect(parseIntent("check NVDA $1")).toMatchObject({ ok: true, intent: { amount: MIN_AMOUNT } });
    expect(parseIntent("nvidia con 2 dólares")).toMatchObject({ ok: true, intent: { ticker: "NVDA" } });
    const amountParam = JSON.parse(JSON.stringify(openApiSpec())).paths["/api/v1/check"].get.parameters.find((p: { name: string }) => p.name === "amount");
    expect(amountParam.schema.minimum).toBe(MIN_AMOUNT);
    expect(dict("en").amountAdjusted("$2")).toContain(`$${MIN_AMOUNT} to`);
    expect(dict("es").amountAdjusted("$2")).toContain(`de $${MIN_AMOUNT} a`);
  });
});
