import { beforeEach, describe, expect, it, vi } from "vitest";

// What Tadashi keeps itself, so charts and recent trades go on when CoinGecko stops.
vi.mock("server-only", () => ({}));
const store = new Map<string, string>();
let storeDown = false;
vi.mock("@/lib/stores/redis", () => ({
  kv: {
    get: async (k: string) => { if (storeDown) throw new Error("Redis 500"); return store.get(k) ?? null; },
    set: async (k: string, v: string) => void store.set(k, v),
    setForever: async (k: string, v: string) => void store.set(k, v),
  },
}));
vi.mock("@/lib/meter", () => ({ tally: async () => {} }));
let cgTrades: Record<string, string>[] = [];
vi.mock("@/lib/adapters/coingecko", () => ({
  tokenTrades: async () => { if (!cgTrades.length) throw new Error("CoinGecko 429"); return cgTrades; },
  coingecko: { name: "mock", history: async () => { throw new Error("CoinGecko 429"); } },
}));
vi.mock("@/lib/adapters/jupiter", () => ({ jupiter: { name: "mock", prices: async () => new Map() }, coveredVolumes: async () => ({}) }));

const { ownSeries, recordOwnPrices } = await import("@/lib/own-history");
const { refreshTrades, storedTrades } = await import("@/lib/trade-store");
const { getOrderFlow } = await import("@/lib/order-flow");
const { getSeries } = await import("@/lib/market-board");
const { SOLANA_STOCKS } = await import("@/lib/registry/solana-versions");
const NVDA = SOLANA_STOCKS.find((s) => s.ticker === "NVDA")!;
const MIN = 60_000, HOUR = 60 * MIN;
const T0 = Date.parse("2026-12-17T06:00:00Z");

const source = (of: (mint: string, i: number) => { usdPrice: number | null; liquidityUsd: number | null }) => ({
  name: "mock",
  prices: async (mints: string[]) => new Map(mints.map((m, i) => [m, { usdPricePrescaled: null, multiplier: null, ...of(m, i) }])),
});
const flat = (p: number) => source(() => ({ usdPrice: p, liquidityUsd: 1e6 }));

beforeEach(() => { store.clear(); storeDown = false; cgTrades = []; vi.useRealTimers(); });

describe("Tadashi's own price history", () => {
  it("keeps the median of a stock's liquid tokens, and makes up no point for a stock without one", async () => {
    const [a, b, c, d] = NVDA.versions.map((v) => v.mint);
    const p: Record<string, [number, number]> = { [a]: [100, 1e6], [b]: [104, 1e6], [c]: [500, 10], [d]: [0, 1e6] };
    expect(await recordOwnPrices(source((m) => ({ usdPrice: p[m]?.[0] ?? null, liquidityUsd: p[m]?.[1] ?? null })), T0)).toBe(1);
    expect(JSON.parse(store.get("tadashi:own:15m:NVDA")!)).toEqual([[T0, 102]]);
    expect(store.has("tadashi:own:15m:TSLA")).toBe(false);
  });

  it("says nothing until it covers most of the range, so a short history is never called a 24 h move", async () => {
    for (let i = 0; i <= 18 * 4; i++) await recordOwnPrices(flat(100 + i), T0 + i * 15 * MIN);
    expect(await ownSeries("NVDA", 1, T0 + 18 * HOUR)).toEqual([]);
    for (let i = 73; i <= 30 * 4; i++) await recordOwnPrices(flat(100 + i), T0 + i * 15 * MIN);
    const day = await ownSeries("NVDA", 1, T0 + 30 * HOUR);
    expect(day).toHaveLength(97);
    expect(day.at(-1)).toEqual([T0 + 30 * HOUR, 220]);
    expect(await ownSeries("NVDA", 7, T0 + 30 * HOUR)).toEqual([]);
    expect(JSON.parse(store.get("tadashi:own:1h:NVDA")!)).toHaveLength(31);
    expect(JSON.parse(store.get("tadashi:own:15m:NVDA")!).length).toBeLessThanOrEqual(101);
  });

  it("a store that doesn't answer never erases what was kept", async () => {
    await recordOwnPrices(flat(100), T0);
    storeDown = true;
    await expect(recordOwnPrices(flat(101), T0 + HOUR)).rejects.toThrow("Redis");
    expect(JSON.parse(store.get("tadashi:own:1h:NVDA")!)).toEqual([[T0, 100]]);
  });

  it("the chart uses the kept provider history while it moves, and Tadashi's own once that one stopped", async () => {
    const now = Date.now();
    const put = (key: string, end: number, price: number) =>
      store.set(key, JSON.stringify(key.includes(":gt:")
        ? { at: end, data: Array.from({ length: 24 }, (_, i) => [end - (23 - i) * HOUR, price]) }
        : Array.from({ length: 24 }, (_, i) => [end - (23 - i) * HOUR, price])));
    put("tadashi:own:15m:NVDA", now, 2);
    put("tadashi:gt:1h:NVDA", now - HOUR, 1);
    expect((await getSeries("NVDA", 1)).at(-1)![1]).toBe(1);
    put("tadashi:gt:1h:NVDA", now - 5 * HOUR, 1);
    expect((await getSeries("NVDA", 1)).at(-1)![1]).toBe(2);
    store.delete("tadashi:own:15m:NVDA");
    expect((await getSeries("NVDA", 1)).at(-1)![1]).toBe(1);
  });
});

describe("recent trades without CoinGecko", () => {
  const mint = NVDA.versions[0].mint;
  const row = (tx: string, to: string, from: string, usd: string, at: number) => ({ attributes: { tx_hash: tx, to_token_address: to, from_token_address: from, volume_in_usd: usd, block_timestamp: new Date(at).toISOString(), kind: "buy" } });
  let asked: string[] = [], status = 200;
  const run = async (budget: number) => { vi.useFakeTimers({ toFake: ["setTimeout"] }); const r = refreshTrades(budget); await vi.runAllTimersAsync(); vi.useRealTimers(); return r; };
  beforeEach(() => {
    asked = []; status = 200;
    for (const s of SOLANA_STOCKS.slice(0, 2)) store.set(`tadashi:gt:pool:${s.ticker}`, JSON.stringify({ at: Date.now(), data: { pool: `P-${s.ticker}`, mint: s.versions[0].mint } }));
    vi.stubGlobal("fetch", async (u: string) => {
      asked.push(u);
      const now = Date.now();
      return Response.json({ data: u.includes("P-NVDA") ? [row("b", mint, "USDC", "50", now - MIN), row("s", "USDC", mint, "20", now - 2 * MIN), row("x", "A", "B", "9", now), row("old", mint, "USDC", "70", now - 3 * HOUR)] : [] }, { status });
    });
  });

  it("the cron keeps them, and tells a buy from a sell by the token received", async () => {
    expect(await run(200_000)).toEqual({ calls: 2, limited: false });
    const flow = await getOrderFlow();
    expect(flow.source).toBe("GeckoTerminal");
    expect(flow.trades.map((t) => [t.id, t.side, t.usd])).toEqual([["b:NVDAx", "buy", 50], ["s:NVDAx", "sell", 20]]);
    expect(await storedTrades("NVDA", Date.now() + 3 * HOUR)).toMatchObject({ trades: [] });
    expect((await run(200_000)).calls).toBe(0);
  });

  it("a page view never asks the provider; no time left, no call; a 429 stops the run", async () => {
    expect((await getOrderFlow()).trades).toEqual([]);
    expect((await run(10_000)).calls).toBe(0);
    expect(asked).toEqual([]);
    status = 429;
    expect(await run(200_000)).toEqual({ calls: 1, limited: true });
  });

  it("CoinGecko's trades come first when it answers", async () => {
    await run(200_000);
    cgTrades = [{ kind: "sell", volume_in_usd: "12", block_timestamp: new Date().toISOString(), tx_hash: "cg" }];
    const flow = await getOrderFlow(1);
    expect(flow.source).toBe("CoinGecko");
    expect(flow.trades[0]).toMatchObject({ side: "sell", usd: 12 });
  });
});
