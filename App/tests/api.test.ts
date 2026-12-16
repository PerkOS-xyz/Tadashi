import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MintControls, SwapQuote } from "@/lib/core/types";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

// The paid API with its outside world replaced: Redis is a Map, Jupiter and Solana answer what each test sets.
const store = new Map<string, string>();
const closeDays = new Map<string, object[]>();
vi.mock("@/lib/stores/redis", () => ({
  redisConfigured: () => true,
  redisStore: { name: "mock", append: async () => {}, read: async (day: string) => closeDays.get(day) ?? [] },
  kv: {
    incr: async (k: string) => { const n = Number(store.get(k) ?? 0) + 1; store.set(k, String(n)); return n; },
    decr: async (k: string) => { store.set(k, String(Number(store.get(k) ?? 0) - 1)); },
    get: async (k: string) => store.get(k) ?? null,
    set: async (k: string, v: string) => { store.set(k, v); },
    setNxForever: async (k: string, v: string) => (store.has(k) ? false : (store.set(k, v), true)),
    push: async () => {},
    setNx: async (k: string, v: string) => (store.has(k) ? false : (store.set(k, v), true)),
    del: async (k: string) => { store.delete(k); },
    keys: async () => [...store.keys()],
  },
}));
vi.mock("next/server", () => ({ connection: async () => {} }));
// The x402 facilitator, replaced: no test reaches the network.
let feePayer: string | null = null;
vi.mock("@/lib/x402/facilitator", () => ({ httpFacilitator: { name: "mock", feePayer: async () => feePayer, verify: async () => ({ isValid: true }), settle: async () => ({ success: true, transaction: "sigApi", network: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp" }) } }));

const quotes = new Map<string, SwapQuote | "throw">();
const controls = new Map<string, MintControls | null | "throw">();
const answer = (mint: string) => {
  const q = quotes.get(mint);
  if (!q || q === "throw") throw new Error("Jupiter swap 429");
  return q;
};
let plainCalls = 0;
vi.mock("@/lib/adapters/jupiter", () => ({
  jupiterQuotes: { name: "mock", quoteUsdc: async (mint: string) => answer(mint) },
  jupiterPlainQuotes: { name: "mock", quoteUsdc: async (mint: string) => { plainCalls++; return answer(mint); } },
  jupiter: { name: "mock", prices: async () => new Map() },
}));
vi.mock("@/lib/adapters/solana-rpc", () => ({
  solanaRpc: {
    controls: async (mint: string) => {
      const c = controls.get(mint);
      if (c === "throw") throw new Error("Solana RPC getAccountInfo: HTTP 429");
      return c ?? null;
    },
  },
  mintUnits: async () => ({ decimals: 8, multiplier: 1 }),
  rawBalances: async () => new Map(),
}));
vi.mock("@/lib/adapters/coingecko", () => ({ coingecko: { name: "mock", tokenHistory: async () => [] } }));

const NVDA = SOLANA_STOCKS.find((s) => s.ticker === "NVDA")!;
const [X, ONDO, BACKPACK, SECURITIZE] = NVDA.versions.map((v) => v.mint);
vi.mock("@/lib/compare", async () => {
  const { solanaRpc } = await import("@/lib/adapters/solana-rpc");
  const m = {
  getCompare: async (ticker: string) =>
    ticker === "NVDA"
      ? {
          stock: NVDA,
          market: "closed",
          reference: { priceUsd: 100, closeAt: "2026-12-11T21:00:00.000Z", method: "median-of-tokens-at-close", sampleSize: 3 },
          lastClose: new Date("2026-12-11T21:00:00Z"),
          nextOpen: new Date("2026-12-14T14:30:00Z"),
          versions: NVDA.versions.map((v) => ({ coinId: v.coingeckoId, symbol: v.symbol, issuer: v.issuer, mint: v.mint, priceUsd: 100, volume24hUsd: 1_000_000, gapPct: 0, tradable: true })),
          cheapest: null,
        }
      : null,
};
  return { ...m, compareOnce: m.getCompare, controlsOnce: (mint: string) => solanaRpc.controls(mint) };
});

const { formatCount, judgeUsage, KEY_PATTERN, monthOf, nextMonthStart, PLAN_IDS, PLANS } = await import("@/lib/api/plans");
const { hashKey, keyFromRequest, keyRedisKey, parseRecord, usageKeys } = await import("@/lib/api/keys");
const { ApiError, withApiKey } = await import("@/lib/api/gate");
const { closeFromSamples } = await import("@/lib/api/close");
const { assembleCheck, cachedApiCheck, getApiCheck, judgeToken, renderCheck } = await import("@/lib/api/check");
const { accessOf, getTokens, isCoveredMint } = await import("@/lib/api/tokens");
const { API_PATHS, openApiSpec } = await import("@/lib/api/openapi");
const { getCheck } = await import("@/lib/check");

const rules = (o: Partial<MintControls> = {}): MintControls => ({ mint: "", frozenByDefault: false, paused: false, canFreeze: true, canMoveAnyBalance: true, canPause: true, transferHookActive: false, ...o });
const quote = (mint: string, cost: number, amountUsd = 500): SwapQuote => ({ mint, amountUsd, available: true, shares: amountUsd / cost, costPerShareUsd: cost, priceImpactPct: 0.05, route: ["pool"], feeBps: 10, tadashiFeeBps: 0 });
const noRoute = (mint: string): SwapQuote => ({ mint, amountUsd: 500, available: false, shares: null, costPerShareUsd: null, priceImpactPct: null, route: [], reason: "no-route" });

const KEY = "tds_" + "a1".repeat(20);
let seq = 0;
/** Stores a key the way scripts/api-keys.mjs does. Each one gets its own key string, so nothing is remembered between tests. */
function addKey(plan: "trial" | "starter" | "pro", o: { disabled?: boolean } = {}) {
  const raw = "tds_" + String(++seq).padStart(40, "0");
  const id = `k_${String(seq).padStart(8, "0")}`;
  store.set(keyRedisKey(raw), JSON.stringify({ id, name: "Test customer", plan, createdAt: "2026-12-14T00:00:00.000Z", ...o }));
  return { raw, id };
}
const call = (raw: string | null, handler: () => Promise<unknown> = async () => ({ ok: true })) =>
  withApiKey(new Request("https://www.tadashi.app/api/v1/check?ticker=NVDA", { headers: raw ? { authorization: `Bearer ${raw}` } : {} }), handler);
const monthCount = (id: string) => Number(store.get(usageKeys(id, new Date()).month) ?? 0);

// A Saturday: the US market is closed and the last close is Friday 11 Dec 2026, 21:00 UTC.
const SAT = new Date("2026-12-12T15:00:00Z");
const FRI_CLOSE = "2026-12-11T21:00:00.000Z";
const sample = (minutesToClose: number, prices: Record<string, number | null>, o: object = {}) => ({
  at: new Date(new Date(FRI_CLOSE).getTime() - minutesToClose * 60_000 + 45_000).toISOString(),
  close: FRI_CLOSE,
  minutesToClose,
  samples: Object.entries(prices).map(([mint, usdPrice]) => ({ ticker: "NVDA", mint, usdPrice })),
  ...o,
});

beforeEach(() => {
  store.clear();
  closeDays.clear();
  quotes.clear();
  controls.clear();
  plainCalls = 0;
  delete (globalThis as { __closeDays?: unknown }).__closeDays;
  delete (globalThis as { __apiRefused?: unknown }).__apiRefused;
});

describe("plans and limits (lib/api/plans.ts)", () => {
  it("has the two paid plans at their prices, and each bigger plan allows more", () => {
    expect(PLANS.starter.priceUsd).toBe(49);
    expect(PLANS.pro.priceUsd).toBe(149);
    expect(PLANS.trial.priceUsd).toBe(0);
    expect(PLAN_IDS).toEqual(["trial", "starter", "pro"]);
    expect(PLANS.trial.perMonth).toBeLessThan(PLANS.starter.perMonth);
    expect(PLANS.starter.perMonth).toBeLessThan(PLANS.pro.perMonth);
    expect(PLANS.trial.perMinute).toBeLessThan(PLANS.starter.perMinute);
    expect(PLANS.starter.perMinute).toBeLessThan(PLANS.pro.perMinute);
  });

  it("lets the last call of the minute and of the month through, and refuses the next one", () => {
    const now = new Date("2026-12-14T10:00:20Z");
    const p = PLANS.starter;
    expect(judgeUsage(p, { minute: p.perMinute, month: p.perMonth }, now)).toEqual({ ok: true, remainingMinute: 0, remainingMonth: 0 });
    expect(judgeUsage(p, { minute: p.perMinute + 1, month: 5 }, now)).toEqual({ ok: false, code: "rate-limited", retryAfterSeconds: 40 });
    const over = judgeUsage(p, { minute: 1, month: p.perMonth + 1 }, now);
    expect(over).toMatchObject({ ok: false, code: "quota-exceeded" });
    // Until 1 Jan 2027 00:00 UTC.
    expect(over.ok === false && over.retryAfterSeconds).toBe(Math.ceil((Date.UTC(2027, 0, 1) - now.getTime()) / 1000));
  });

  it("counts by calendar month in UTC", () => {
    expect(monthOf(new Date("2026-12-31T23:59:59Z"))).toBe("2026-12");
    expect(monthOf(new Date("2027-01-01T00:00:00Z"))).toBe("2027-01");
    expect(nextMonthStart(new Date("2026-12-14T10:00:00Z")).toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(formatCount(100000)).toBe("100,000");
  });
});

describe("keys (lib/api/keys.ts)", () => {
  it("reads the key from Authorization or x-tadashi-key, and only when it has the right shape", () => {
    const req = (headers: Record<string, string>) => new Request("https://x.test", { headers });
    expect(keyFromRequest(req({ authorization: `Bearer ${KEY}` }))).toBe(KEY);
    expect(keyFromRequest(req({ authorization: `bearer ${KEY}` }))).toBe(KEY);
    expect(keyFromRequest(req({ "x-tadashi-key": KEY }))).toBe(KEY);
    expect(keyFromRequest(req({}))).toBeNull();
    expect(keyFromRequest(req({ authorization: "Bearer not-a-key" }))).toBeNull();
    expect(keyFromRequest(req({ authorization: `Bearer ${KEY}00` }))).toBeNull();
    expect(keyFromRequest(req({ authorization: `Bearer ${KEY.toUpperCase()}` }))).toBeNull();
    expect(KEY_PATTERN.test(KEY)).toBe(true);
  });

  it("stores the SHA-256 of a key, never the key", () => {
    expect(hashKey(KEY)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashKey(KEY)).toBe(hashKey(KEY));
    expect(keyRedisKey(KEY)).toBe(`tadashi:apikey:${hashKey(KEY)}`);
    expect(keyRedisKey(KEY)).not.toContain(KEY.slice(4));
  });

  it("ignores a stored record that is broken or names a plan that doesn't exist", () => {
    expect(parseRecord(null)).toBeNull();
    expect(parseRecord("not json")).toBeNull();
    expect(parseRecord(JSON.stringify({ id: "k_1", name: "A", plan: "gold", createdAt: "x" }))).toBeNull();
    expect(parseRecord(JSON.stringify({ id: "k_1", name: "A", plan: "pro", createdAt: "x" }))).toEqual({ id: "k_1", name: "A", plan: "pro", createdAt: "x", disabled: false });
  });
});

describe("the gate of every paid endpoint (lib/api/gate.ts)", () => {
  it("refuses a call without a key, with an unknown key, and with a key that was switched off", async () => {
    const none = await call(null);
    expect(none.status).toBe(401);
    expect((await none.json()).error.code).toBe("unauthorized");
    expect(none.headers.get("www-authenticate")).toContain("Bearer");
    expect((await call(KEY)).status).toBe(401);
    const off = await call(addKey("pro", { disabled: true }).raw);
    expect(off.status).toBe(403);
    expect((await off.json()).error.code).toBe("key-disabled");
  });

  it("without a key, says what one call costs (x402) and still how to get a key; a wrong key is never offered to pay", async () => {
    feePayer = "CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww";
    delete (globalThis as { __x402Terms?: unknown }).__x402Terms;
    const none = await call(null);
    expect(none.status).toBe(402);
    expect(none.headers.get("www-authenticate")).toContain("Bearer");
    const asked = JSON.parse(Buffer.from(none.headers.get("PAYMENT-REQUIRED")!, "base64").toString());
    expect(asked.accepts[0]).toMatchObject({ scheme: "exact", amount: "10000" });
    expect((await call(KEY)).status).toBe(401);
    const transaction = Buffer.concat([Buffer.from([1]), Buffer.alloc(184, 9)]).toString("base64");
    const payment = Buffer.from(JSON.stringify({ x402Version: 2, accepted: asked.accepts[0], payload: { transaction } })).toString("base64");
    const paid = await withApiKey(new Request("https://www.tadashi.app/api/v1/check", { headers: { "PAYMENT-SIGNATURE": payment } }), async () => ({ hello: "world" }));
    expect(paid.status).toBe(200);
    expect(await paid.json()).toEqual({ hello: "world" });
    feePayer = null;
    delete (globalThis as { __x402Terms?: unknown }).__x402Terms;
  });

  it("answers a good call with the plan's limits in the headers and counts it once", async () => {
    const { raw, id } = addKey("starter");
    const res = await call(raw, async () => ({ hello: "world" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ hello: "world" });
    expect(res.headers.get("x-tadashi-plan")).toBe("starter");
    expect(res.headers.get("x-ratelimit-limit")).toBe(String(PLANS.starter.perMinute));
    expect(res.headers.get("x-ratelimit-remaining")).toBe(String(PLANS.starter.perMinute - 1));
    expect(res.headers.get("x-quota-limit")).toBe(String(PLANS.starter.perMonth));
    expect(res.headers.get("x-quota-remaining")).toBe(String(PLANS.starter.perMonth - 1));
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(monthCount(id)).toBe(1);
  });

  it("stops at the plan's calls per minute, and the refused calls don't use up the month", async () => {
    const { raw, id } = addKey("trial");
    for (let i = 0; i < PLANS.trial.perMinute; i++) expect((await call(raw)).status).toBe(200);
    const res = await call(raw);
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe("rate-limited");
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(res.headers.get("x-ratelimit-remaining")).toBe("0");
    await call(raw);
    expect(monthCount(id)).toBe(PLANS.trial.perMinute);
  });

  it("stops when the month is used up, and says when it starts again", async () => {
    const { raw, id } = addKey("trial");
    store.set(usageKeys(id, new Date()).month, String(PLANS.trial.perMonth));
    const res = await call(raw);
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe("quota-exceeded");
    expect(res.headers.get("x-quota-remaining")).toBe("0");
    expect(res.headers.get("x-quota-reset")).toBe(nextMonthStart(new Date()).toISOString());
    expect(monthCount(id)).toBe(PLANS.trial.perMonth);
  });

  it("doesn't count a call Tadashi could not answer, and never shows an internal error", async () => {
    const { raw, id } = addKey("starter");
    const busy = await call(raw, async () => { throw new ApiError("busy", undefined, 12); });
    expect(busy.status).toBe(503);
    expect(busy.headers.get("retry-after")).toBe("12");
    const crash = await call(raw, async () => { throw new Error("Redis 500 at tadashi-internal-host"); });
    expect(crash.status).toBe(502);
    const body = await crash.json();
    expect(body.error.code).toBe("upstream-unavailable");
    expect(JSON.stringify(body)).not.toContain("internal-host");
    expect(monthCount(id)).toBe(0);
  });

  it("counts a call that was the caller's mistake", async () => {
    const { raw, id } = addKey("starter");
    const res = await call(raw, async () => { throw new ApiError("invalid-request", "lang is en or es."); });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toEqual({ code: "invalid-request", message: "lang is en or es." });
    expect(monthCount(id)).toBe(1);
  });

  it("makes an address that keeps sending wrong keys wait, without looking them up", async () => {
    const from = (ip: string, raw: string) => withApiKey(new Request("https://www.tadashi.app/api/v1/tokens", { headers: { authorization: `Bearer ${raw}`, "x-forwarded-for": ip } }), async () => ({ ok: true }));
    for (let i = 0; i < 30; i++) expect((await from("203.0.113.9", "tds_" + String(i).padStart(40, "f"))).status).toBe(401);
    const good = addKey("starter");
    const blocked = await from("203.0.113.9", good.raw);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("60");
    expect(monthCount(good.id)).toBe(0);
    // Another address is not affected.
    expect((await from("203.0.113.10", good.raw)).status).toBe(200);
  });

  it("keeps each customer's count apart", async () => {
    const a = addKey("starter");
    const b = addKey("starter");
    await call(a.raw);
    await call(a.raw);
    await call(b.raw);
    expect([monthCount(a.id), monthCount(b.id)]).toEqual([2, 1]);
  });
});

describe("the estimated close from Tadashi's own samples (lib/api/close.ts)", () => {
  it("takes the sample nearest to the close and the median of the stock's tokens in it", () => {
    const records = [sample(4, { [X]: 90, [ONDO]: 90, [BACKPACK]: 90 }), sample(-1, { [X]: 100, [ONDO]: 104, [BACKPACK]: 101, [SECURITIZE]: null }), sample(-6, { [X]: 110 })];
    expect(closeFromSamples(records, "NVDA", FRI_CLOSE)).toMatchObject({ priceUsd: 101, closeAt: FRI_CLOSE, sampleSize: 3, source: "tadashi" });
  });

  it("at the same distance, prefers the sample taken after the close", () => {
    expect(closeFromSamples([sample(2, { [X]: 90 }), sample(-2, { [X]: 100 })], "NVDA", FRI_CLOSE)?.priceUsd).toBe(100);
  });

  it("gives no close rather than a wrong one: far samples, forced runs, another day's close, another stock", () => {
    expect(closeFromSamples([sample(29, { [X]: 90 }), sample(-11, { [X]: 95 })], "NVDA", FRI_CLOSE)).toBeNull();
    expect(closeFromSamples([sample(-1, { [X]: 100 }, { forced: true })], "NVDA", FRI_CLOSE)).toBeNull();
    expect(closeFromSamples([sample(-1, { [X]: 100 })], "NVDA", "2026-12-10T21:00:00.000Z")).toBeNull();
    expect(closeFromSamples([sample(-1, { [X]: 100 })], "TSLA", FRI_CLOSE)).toBeNull();
    expect(closeFromSamples([], "NVDA", FRI_CLOSE)).toBeNull();
  });

  it("moves to the next nearest sample when the nearest has no price for the stock", () => {
    expect(closeFromSamples([sample(-1, { [X]: null }), sample(4, { [X]: 98, [ONDO]: 100 })], "NVDA", FRI_CLOSE)).toMatchObject({ priceUsd: 99, sampleSize: 2 });
  });
});

describe("the check the API returns (lib/api/check.ts)", () => {
  const v = (mint: string) => NVDA.versions.find((x) => x.mint === mint)!;

  it("judges a token in the page's order: the issuer's block, then an unread mint, then the quote", () => {
    expect(judgeToken(v(X), quote(X, 101), rules(), 100)).toMatchObject({ canBuy: true, reason: null, gapVsEstimatedClosePct: expect.closeTo(1, 6) });
    // A quote is not enough: new holders start frozen, so a normal purchase would fail. No price is shown for it.
    expect(judgeToken(v(SECURITIZE), quote(SECURITIZE, 99), rules({ frozenByDefault: true }), 100)).toMatchObject({ canBuy: false, reason: "issuer-approval", quote: null, gapVsEstimatedClosePct: null });
    expect(judgeToken(v(X), quote(X, 101), rules({ paused: true }), 100)).toMatchObject({ canBuy: false, reason: "paused" });
    // The mint could not be read: not counted as buyable, and the powers are null, never "none".
    expect(judgeToken(v(X), quote(X, 101), null, 100)).toMatchObject({ canBuy: false, reason: "rules-unread", issuerCan: null, rules: null });
    expect(judgeToken(v(X), noRoute(X), rules(), 100)).toMatchObject({ canBuy: false, reason: "no-route" });
    expect(judgeToken(v(X), { ...noRoute(X), reason: "error" }, rules(), 100)).toMatchObject({ canBuy: false, reason: "quote-unavailable" });
    expect(judgeToken(v(X), quote(X, 101), rules(), null).gapVsEstimatedClosePct).toBeNull();
  });

  it("names the issuer's powers as read from the mint", () => {
    const t = judgeToken(v(ONDO), quote(ONDO, 100), rules({ canMoveAnyBalance: false, transferHookActive: true }), null);
    expect(t.issuerCan).toEqual({ freeze: true, pause: true, moveOutOfWallet: false });
    expect(t.rules).toEqual({ newHoldersStartFrozen: false, transfersPaused: false, transferHook: true });
  });

  it("finds the lowest price and the spread among the tokens that can be bought, and flags the one far from the others", () => {
    const tokens = [judgeToken(v(X), quote(X, 100), rules(), 100), judgeToken(v(ONDO), quote(ONDO, 101), rules(), 100), judgeToken(v(BACKPACK), quote(BACKPACK, 112), rules(), 100), judgeToken(v(SECURITIZE), quote(SECURITIZE, 50), rules({ frozenByDefault: true }), 100)];
    const c = assembleCheck(NVDA, 500, tokens, null, SAT);
    expect(c.lowest).toMatchObject({ mint: X, costPerShareUsd: 100 });
    expect(c.spreadUsd).toBeCloseTo(60, 6);
    expect(c.market).toBe("closed");
    expect(c.lastClose).toBe(FRI_CLOSE);
    expect(c.tokens.find((t) => t.mint === BACKPACK)!.flags.map((f) => f.kind)).toEqual(["peers"]);
    expect(c.tokens.find((t) => t.mint === X)!.flags).toEqual([]);
    // The blocked token's low quote never becomes "the lowest".
    expect(c.tokens.find((t) => t.mint === SECURITIZE)!.quote).toBeNull();
  });

  it("gives the same answer as the page for the same quotes and rules", async () => {
    quotes.set(X, quote(X, 101)).set(ONDO, quote(ONDO, 102)).set(BACKPACK, "throw").set(SECURITIZE, quote(SECURITIZE, 99));
    controls.set(X, rules()).set(ONDO, rules({ canMoveAnyBalance: false })).set(BACKPACK, rules()).set(SECURITIZE, rules({ frozenByDefault: true }));
    const page = await getCheck("NVDA", 500, SAT);
    const api = await getApiCheck("NVDA", 500, SAT);
    expect(api!.summary.tokens).toEqual(page!.summary.tokens);
    expect(api!.summary.best).toMatchObject({ issuer: page!.summary.best!.issuer, costPerShareUsd: page!.summary.best!.costPerShareUsd });
    const out = renderCheck(api!, "en", false);
    expect(out.answer.verdict).toContain("You can buy 2 of the 4 Nvidia tokens with a normal wallet");
    expect(out.answer.canBuy).toContain("issuer-approved wallets only");
    expect(out.page).toBe("https://www.tadashi.app/en/s/NVDA?amount=500");
    expect(out).not.toHaveProperty("summary");
  });

  it("never takes an unread mint for a token without rules, even when Solana doesn't answer", async () => {
    for (const m of [X, ONDO, BACKPACK, SECURITIZE]) { quotes.set(m, quote(m, 100)); controls.set(m, "throw"); }
    const api = await getApiCheck("NVDA", 500, SAT);
    expect(api!.tokens.every((t) => !t.canBuy && t.reason === "rules-unread" && t.issuerCan === null)).toBe(true);
    expect(renderCheck(api!, "es", false).answer).toMatchObject({ state: "unknown", issuerCan: null });
  });

  it("uses Tadashi's own close for the gap, and says so", async () => {
    closeDays.set("2026-12-11", [sample(-1, { [X]: 100, [ONDO]: 100, [BACKPACK]: 100 })]);
    for (const m of [X, ONDO, BACKPACK, SECURITIZE]) { quotes.set(m, quote(m, 102)); controls.set(m, rules()); }
    const api = await getApiCheck("NVDA", 500, SAT);
    expect(api!.estimatedClose).toMatchObject({ priceUsd: 100, source: "tadashi", closeAt: FRI_CLOSE });
    expect(api!.lowest!.gapVsEstimatedClosePct).toBeCloseTo(2, 6);
    expect(renderCheck(api!, "en", false).answer.price).toContain("2.0% above the estimated close");
  });

  it("returns null for a stock Tadashi doesn't cover", async () => {
    expect(await getApiCheck("ZZZZ", 500, SAT)).toBeNull();
    expect(await cachedApiCheck("ZZZZ", 500, SAT)).toBeNull();
  });

  it("reuses a recent check for the same stock and amount instead of asking Jupiter again", async () => {
    for (const m of [X, ONDO, BACKPACK, SECURITIZE]) { quotes.set(m, quote(m, 100)); controls.set(m, rules()); }
    const first = await cachedApiCheck("nvda", 500, SAT);
    const second = await cachedApiCheck("NVDA", 500, SAT);
    expect([first!.cached, second!.cached]).toEqual([false, true]);
    expect(second!.data.asOf).toBe(first!.data.asOf);
    expect(plainCalls).toBe(4);
    expect((await cachedApiCheck("NVDA", 600, SAT))!.cached).toBe(false);
  });

  it("doesn't keep an answer where something could not be read or quoted", async () => {
    for (const m of [X, ONDO, BACKPACK, SECURITIZE]) { quotes.set(m, quote(m, 100)); controls.set(m, rules()); }
    quotes.set(BACKPACK, "throw");
    await cachedApiCheck("NVDA", 500, SAT);
    expect((await cachedApiCheck("NVDA", 500, SAT))!.cached).toBe(false);
  });

  it("answers 'busy' when too many new checks are asked in a minute, so the page keeps its share of Jupiter", async () => {
    for (const m of [X, ONDO, BACKPACK, SECURITIZE]) { quotes.set(m, quote(m, 100)); controls.set(m, rules()); }
    let busy: unknown = null;
    for (let amount = 100; amount < 140 && !busy; amount++) await cachedApiCheck("NVDA", amount, SAT).catch((e) => { busy = e; });
    expect(busy).toBeInstanceOf(ApiError);
    expect((busy as InstanceType<typeof ApiError>).code).toBe("busy");
    // 20 new checks went through (the default budget); a check already computed is still answered.
    expect(plainCalls).toBe(20 * 4);
    expect((await cachedApiCheck("NVDA", 100, SAT))!.cached).toBe(true);
  });
});

describe("the token list (lib/api/tokens.ts)", () => {
  it("says who can hold a token from the mint's rules alone", () => {
    expect(accessOf(rules())).toBe("open");
    expect(accessOf(rules({ frozenByDefault: true }))).toBe("issuer-approval");
    expect(accessOf(rules({ paused: true }))).toBe("paused");
    expect(accessOf(null)).toBe("unknown");
  });

  it("lists every covered token, or the tokens of one stock", async () => {
    controls.set(X, rules()).set(SECURITIZE, rules({ frozenByDefault: true }));
    const all = await getTokens(null, SAT);
    expect(all!.count).toBe(SOLANA_STOCKS.reduce((n, s) => n + s.versions.length, 0));
    const one = await getTokens("nvda", SAT);
    expect(one!.tokens.map((t) => t.access)).toEqual(["open", "unknown", "unknown", "issuer-approval"]);
    expect(one!.unread).toBe(2);
    expect(await getTokens("ZZZZ", SAT)).toBeNull();
    expect(isCoveredMint(X)).toBe(true);
    expect(isCoveredMint("So11111111111111111111111111111111111111112")).toBe(false);
  });
});

describe("the API as a whole", () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

  it("describes every route it serves, and serves every route it describes", () => {
    const spec = openApiSpec();
    expect(Object.keys(spec.paths)).toEqual([...API_PATHS]);
    for (const p of API_PATHS) {
      const file = join(root, "app", p.replace(/\{(\w+)\}/g, "[$1]"), "route.ts");
      expect(existsSync(file), file).toBe(true);
    }
    expect(existsSync(join(root, "app/api/v1/openapi.json/route.ts"))).toBe(true);
    for (const id of PLAN_IDS) expect(spec.info.description).toContain(`${PLANS[id].name}: ${PLANS[id].perMonth} calls a month`);
    expect(JSON.stringify(spec)).not.toMatch(/\bbest\b|\bsafe\b|recommend|\bbet\b/i);
  });

  it("is built without CoinGecko: nothing the API imports reaches a market-data provider", () => {
    const banned = ["lib/adapters/coingecko.ts", "lib/snapshot.ts", "lib/sources.ts", "lib/compare.ts", "lib/check.ts", "lib/holdings.ts", "lib/token-board.ts", "lib/market-board.ts"];
    const seen = new Set<string>();
    const walk = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const m of readFileSync(join(root, file), "utf8").matchAll(/from "@\/([^"]+)"/g)) {
        const base = m[1];
        const next = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((f) => existsSync(join(root, f)));
        if (next) walk(next);
      }
    };
    for (const p of API_PATHS) walk(join("app", p.replace(/\{(\w+)\}/g, "[$1]"), "route.ts"));
    expect(seen.size).toBeGreaterThan(10);
    expect([...seen].filter((f) => banned.includes(f))).toEqual([]);
    expect(seen.has("lib/adapters/jupiter.ts") && seen.has("lib/adapters/solana-rpc.ts") && seen.has("lib/registry/solana-versions.ts")).toBe(true);
  });
});
