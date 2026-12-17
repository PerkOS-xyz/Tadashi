import { beforeEach, describe, expect, it, vi } from "vitest";

// CoinGecko can stop answering (an outage, or a key that runs out). The check, the stock list and the chart must keep
// working from Tadashi's own sources: the registry, Jupiter's prices and Tadashi's own close sample.
let coingeckoDown = true;
let jupiterDown = false;
let volumes: Record<string, number> = {};
const jupiterPrices = new Map<string, { usdPrice: number | null; usdPricePrescaled: null; multiplier: null; liquidityUsd: number | null }>();
let close: { priceUsd: number; closeAt: string; sampleSize: number } | null = null;

const fail = async () => { throw new Error("CoinGecko 401 on rwas/nvidia"); };
vi.mock("@/lib/adapters/coingecko", () => ({
  coingecko: {
    name: "coingecko",
    listVersions: async () => (coingeckoDown ? fail() : { name: "Nvidia", symbol: "NVDA", versions: [] }),
    priceAt: async () => (coingeckoDown ? fail() : null),
    history: async () => (coingeckoDown ? fail() : [[1, 100], [2, 101]]),
  },
}));
vi.mock("@/lib/adapters/jupiter", () => ({
  coveredVolumes: async () => { if (jupiterDown) throw new Error("Jupiter 429"); return volumes; },
  jupiter: { name: "mock", prices: async (mints: string[]) => { if (jupiterDown) throw new Error("Jupiter 429"); return new Map(mints.map((m) => [m, jupiterPrices.get(m)])); } },
}));
vi.mock("@/lib/api/check", () => ({ ownClose: async () => close }));

const { ownSnapshot } = await import("@/lib/snapshot");
const { getBoard, getSeries } = await import("@/lib/market-board");
const { SOLANA_STOCKS } = await import("@/lib/registry/solana-versions");

const NVDA = SOLANA_STOCKS.find((s) => s.ticker === "NVDA")!;
const NOW = new Date("2026-12-15T04:00:00.000Z");
const price = (usdPrice: number | null, liquidityUsd: number | null = 1_000_000) => ({ usdPrice, usdPricePrescaled: null, multiplier: null, liquidityUsd });

beforeEach(() => {
  coingeckoDown = true;
  jupiterDown = false;
  volumes = {};
  jupiterPrices.clear();
  close = { priceUsd: 123.74, closeAt: "2026-12-14T21:00:00.000Z", sampleSize: 3 };
});

describe("the check without CoinGecko (lib/snapshot.ts ownSnapshot)", () => {
  it("lists the stock's tokens from Tadashi's registry, with Jupiter's prices and Tadashi's own close", async () => {
    const [x, ondo, backpack, securitize] = NVDA.versions.map((v) => v.mint);
    jupiterPrices.set(x, price(124.01)).set(ondo, price(123.53)).set(backpack, price(124.11, 20_000)).set(securitize, price(null));
    const snap = await ownSnapshot(NVDA, NOW);
    expect(snap).toMatchObject({ rwaId: "nvidia", name: "Nvidia", symbol: "NVDA", market: "closed", source: "Tadashi" });
    expect(snap.reference).toEqual({ closeAt: "2026-12-14T21:00:00.000Z", priceUsd: 123.74, method: "median-of-tokens-at-close", sampleSize: 3 });
    expect(snap.solanaVersions.map((v) => v.mint).sort()).toEqual([x, ondo, backpack, securitize].sort());
    const byMint = new Map(snap.solanaVersions.map((v) => [v.mint, v]));
    expect(byMint.get(x)).toMatchObject({ issuer: "xStocks", priceUsd: 124.01, volume24hUsd: null, tradable: true });
    expect(byMint.get(x)!.gapPct).toBeCloseTo((124.01 / 123.74 - 1) * 100, 6);
    // Not enough liquidity on Jupiter, or no Jupiter price at all: not tradable, and no made-up gap.
    expect(byMint.get(backpack)).toMatchObject({ tradable: false });
    expect(byMint.get(securitize)).toMatchObject({ priceUsd: null, tradable: false, gapPct: null });
  });

  it("carries Jupiter's 24 h volume, and leaves unknown volume empty instead of zero", async () => {
    const [x, ondo] = NVDA.versions.map((v) => v.mint);
    volumes = { [x]: 5_000 };
    const byMint = new Map((await ownSnapshot(NVDA, NOW)).solanaVersions.map((v) => [v.mint, v.volume24hUsd]));
    expect(byMint.get(x)).toBe(5_000);
    expect(byMint.get(ondo)).toBeNull();
  });

  it("without Tadashi's own close sample, it says nothing about the gap instead of inventing a close", async () => {
    close = null;
    jupiterPrices.set(NVDA.versions[0].mint, price(124));
    const snap = await ownSnapshot(NVDA, NOW);
    expect(snap.reference).toBeNull();
    expect(snap.solanaVersions.every((v) => v.gapPct === null)).toBe(true);
  });

  it("when Jupiter's price list can't answer either, the snapshot stands without listed prices (the check's quotes still say what can be bought)", async () => {
    jupiterDown = true;
    const snap = await ownSnapshot(NVDA, NOW);
    expect(snap.solanaVersions).toHaveLength(NVDA.versions.length);
    expect(snap.solanaVersions.every((v) => v.priceUsd === null && v.gapPct === null && !v.tradable)).toBe(true);
  });
});

describe("the stock list and the chart without CoinGecko (lib/market-board.ts)", () => {
  it("prices each stock with the median of its tokens on Jupiter, without a move it can't know", async () => {
    for (const s of SOLANA_STOCKS) s.versions.forEach((v, i) => jupiterPrices.set(v.mint, price(100 + i)));
    const board = await getBoard(NOW);
    expect(board.rows).toHaveLength(SOLANA_STOCKS.length);
    for (const r of board.rows) {
      const n = SOLANA_STOCKS.find((s) => s.ticker === r.ticker)!.versions.length;
      expect(r.price).toBe(n % 2 ? 100 + (n - 1) / 2 : 100 + (n - 1) / 2);
      expect(r.change24hPct).toBeNull();
      expect(r.spark).toEqual([]);
    }
  });

  it("leaves the price empty when neither source answers, and never throws", async () => {
    jupiterDown = true;
    const board = await getBoard(NOW);
    expect(board.rows.every((r) => r.price === null)).toBe(true);
  });

  it("gives the chart no points instead of an error, so it can say it isn't available", async () => {
    expect(await getSeries("NVDA", 1)).toEqual([]);
    coingeckoDown = false;
    expect(await getSeries("NVDA", 1)).toEqual([[1, 100], [2, 101]]);
  });
});
