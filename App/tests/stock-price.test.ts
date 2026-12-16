import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const store = new Map<string, string>();
vi.mock("@/lib/stores/redis", () => ({
  kv: {
    get: async (k: string) => store.get(k) ?? null,
    set: async (k: string, v: string) => void store.set(k, v),
  },
}));

const { refreshStockPrices, livePrice } = await import("@/lib/stock-price/store");
const { Refused } = await import("@/lib/stock-price/sources");
const { typicalMove } = await import("@/lib/stock-move");
const { priceFact, unusualGap } = await import("@/lib/summary");

// Tuesday 16 Dec 2026, 11:00 a.m. in New York (open) and 8:00 p.m. (closed).
const OPEN = new Date("2026-12-16T16:00:00Z");
const CLOSED = new Date("2026-12-17T01:00:00Z");
type Src = { name: string; configured: () => boolean; prices: (t: string[]) => Promise<Map<string, { price: number; at: number }>> };
const src = (name: string, fn: (t: string[]) => Promise<Map<string, { price: number; at: number }>>, on = true) =>
  ({ name, configured: () => on, prices: vi.fn(fn) }) satisfies Src;
const all = (t: string[], at = OPEN.getTime()) => new Map(t.map((x) => [x, { price: 100, at }]));

describe("real stock price: failover", () => {
  beforeEach(() => store.clear());

  it("calls nothing while the exchange is closed, or when no source has a key", async () => {
    const a = src("a", async (t) => all(t));
    expect((await refreshStockPrices(CLOSED, [a])).reason).toBe("market-closed");
    expect((await refreshStockPrices(OPEN, [src("b", async (t) => all(t), false)])).reason).toBe("no-source");
    expect(a.prices).not.toHaveBeenCalled();
  });

  it("asks the backup only for what the first couldn't price, and skips stale prices", async () => {
    const a = src("a", async (t) => new Map([[t[0], { price: 100, at: OPEN.getTime() }], [t[1], { price: 50, at: OPEN.getTime() - 10 * 60_000 }]]));
    const b = src("b", async (t) => all(t));
    const r = await refreshStockPrices(OPEN, [a, b]);
    expect(r.bySource.a).toBe(1);
    expect(b.prices.mock.calls[0][0]).toHaveLength(9); // everything but the one "a" priced fresh
    expect(r.priced).toBe(10);
  });

  it("pauses a source that refuses (429) and the next run goes straight to the backup", async () => {
    const a = src("a", async () => { throw new Refused("a", 429); });
    const b = src("b", async (t) => all(t));
    expect((await refreshStockPrices(OPEN, [a, b])).paused).toEqual(["a"]);
    await refreshStockPrices(OPEN, [a, b]);
    expect(a.prices).toHaveBeenCalledTimes(1);
  });

  it("pages read the kept price only while the exchange is open and it's recent", async () => {
    await refreshStockPrices(OPEN, [src("a", async (t) => all(t))]);
    expect((await livePrice("NVDA", OPEN))?.source).toBe("a");
    expect(await livePrice("NVDA", CLOSED)).toBeNull();
    expect(await livePrice("NVDA", new Date(OPEN.getTime() + 10 * 60_000))).toBeNull();
  });
});

describe("token vs the others, and vs a normal day", () => {
  const base = {
    ticker: "NVDA", name: "Nvidia", amountUsd: 50, closed: true, spreadUsd: 0.1,
    tokens: [1, 2, 3].map((i) => ({ issuer: `I${i}`, symbol: `T${i}`, buyable: true, why: null, powers: null })),
    best: { issuer: "I1", symbol: "T1", costPerShareUsd: 100, gapPct: 3 },
  };

  it("a normal day is the median daily move; too little history says nothing", () => {
    expect(typicalMove([100, 101, 100, 102])).toBeNull();
    const closes = Array.from({ length: 30 }, (_, i) => 100 * (i % 2 ? 1.02 : 1));
    expect(typicalMove(closes)).toBeCloseTo(2, 0);
    expect(unusualGap(2, 1.5)).toBe(false); // 2% is within 1.5 normal days of 1.5%
    expect(unusualGap(3, 2.1)).toBe(false);
    expect(unusualGap(0.4, 0.1)).toBe(false); // never under 0.5%
    expect(unusualGap(3, 1.0)).toBe(true);
  });

  it("says when the gap is more than a normal day, which token is away from the others, and the live gap", () => {
    const es = priceFact("es", { ...base, typicalMovePct: 1.2, outlier: { issuer: "Backpack Securities", symbol: "NVDA", pct: 0.8 }, live: { gapPct: -0.21, source: "pyth" } })!;
    expect(es).toContain("más que el movimiento de un día normal de Nvidia (cerca de 1.2%)");
    expect(es).toContain("El NVDA de Backpack está 0.8% por encima de los otros tokens de Nvidia");
    expect(es).toContain("Contra NVDA en la bolsa ahora mismo: 0.21% por debajo");
    const en = priceFact("en", { ...base, typicalMovePct: 2.5 })!;
    expect(en).not.toContain("normal day");
  });
});
