import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));
vi.mock("@/lib/meter", () => ({ tally: async () => {} }));
vi.mock("@/lib/fees", () => ({ tadashiFee: () => null, recordFeeFallback: async () => {} }));
const store = new Map<string, string>();
vi.mock("@/lib/stores/redis", () => ({
  kv: {
    get: async (k: string) => store.get(k) ?? null,
    set: async (k: string, v: string) => void store.set(k, v),
    setNx: async (k: string, v: string) => (store.has(k) ? false : (store.set(k, v), true)),
  },
}));
const { coveredVolumes, jupiter } = await import("@/lib/adapters/jupiter");
const { SOLANA_STOCKS } = await import("@/lib/registry/solana-versions");
const mints = (t: string) => SOLANA_STOCKS.find((s) => s.ticker === t)!.versions.map((v) => v.mint);

let urls: string[] = [];
beforeEach(() => {
  store.clear(); urls = [];
  vi.stubGlobal("fetch", async (u: string) => {
    urls.push(u);
    return Response.json(Object.fromEntries(new URL(u).searchParams.get("ids")!.split(",").map((m) => [m, { usdPrice: 1 }])));
  });
});

describe("Jupiter prices", () => {
  it("every page shares one request for all the tokens Tadashi covers", async () => {
    await jupiter.prices(mints("NVDA"));
    for (const t of ["TSLA", "AAPL", "SPY", "MSTR"]) expect((await jupiter.prices(mints(t))).get(mints(t)[0])?.usdPrice).toBe(1);
    expect(urls).toHaveLength(1);
    expect(new URL(urls[0]).searchParams.get("ids")!.split(",")).toHaveLength(SOLANA_STOCKS.flatMap((s) => s.versions).length);
  });

  it("a token outside the list is asked for on its own", async () => {
    await jupiter.prices(["So11111111111111111111111111111111111111112"]);
    expect(urls[0]).toContain("ids=So11111111111111111111111111111111111111112");
  });

  it("24 h volume is bought plus sold, in one request for everyone; a token without a figure is left out", async () => {
    const [a, b] = mints("NVDA");
    vi.stubGlobal("fetch", async (u: string) => { urls.push(u); return Response.json([{ id: a, stats24h: { buyVolume: 10, sellVolume: 5 } }, { id: b }, { id: "other", stats24h: { buyVolume: 9 } }]); });
    expect(await coveredVolumes()).toEqual({ [a]: 15 });
    await coveredVolumes();
    expect(urls).toHaveLength(1);
  });
});
