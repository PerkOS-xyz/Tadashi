import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const store = new Map<string, string>();
vi.mock("@/lib/stores/redis", () => ({
  kv: {
    get: async (k: string) => store.get(k) ?? null,
    set: async (k: string, v: string) => void store.set(k, v),
    setForever: async (k: string, v: string) => void store.set(k, v),
  },
}));
const calls: string[] = [];
let limitAfter = Infinity;
vi.mock("@/lib/adapters/geckoterminal", () => {
  class RateLimited extends Error {}
  const guard = () => { if (calls.length >= limitAfter) throw new RateLimited("429"); };
  return {
    RateLimited,
    deepestPool: async (mints: string[]) => { guard(); calls.push(`pool:${mints[0]}`); return { pool: "P", mint: mints[0] }; },
    closes: async (_p: string, mint: string, frame: string) => {
      guard(); calls.push(`${frame}:${mint}`);
      const day = 86_400_000, t0 = 1_800_000_000_000;
      return Array.from({ length: 20 }, (_, i) => [t0 - (19 - i) * day, 100 + i] as [number, number]);
    },
  };
});
vi.useFakeTimers({ toFake: ["setTimeout"] });

const { refreshCharts, storedSeries } = await import("@/lib/chart-store");

describe("chart store", () => {
  beforeEach(() => { store.clear(); calls.length = 0; limitAfter = Infinity; });

  it("pages read only what the cron stored: nothing is fetched on read", async () => {
    expect(await storedSeries("NVDA", 1)).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("fills 24 h charts first, then longer ones, and serves them; a second run right after fetches nothing", async () => {
    const run = refreshCharts(10_000_000);
    await vi.runAllTimersAsync();
    const r = await run;
    expect(r.limited).toBe(false);
    expect(calls.findIndex((c) => c.startsWith("1d:"))).toBeGreaterThan(calls.filter((c) => c.startsWith("1h:")).length);
    expect((await storedSeries("NVDA", 1)).length).toBe(2); // the last day of the hourly series
    expect((await storedSeries("NVDA", 7)).length).toBe(8); // the last 7 days of the hourly series
    expect((await storedSeries("NVDA", 90)).length).toBe(20);
    calls.length = 0;
    const again = refreshCharts(10_000_000);
    await vi.runAllTimersAsync();
    expect((await again).calls).toBe(0);
  });

  it("stops at the first 429 and keeps what it already stored", async () => {
    limitAfter = 3;
    const run = refreshCharts(10_000_000);
    await vi.runAllTimersAsync();
    const r = await run;
    expect(r.limited).toBe(true);
    expect(r.updated.length).toBeGreaterThan(0);
  });
});
