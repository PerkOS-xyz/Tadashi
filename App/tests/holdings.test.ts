import { describe, expect, it, vi } from "vitest";

// A wallet's stock tokens, with the chain and the price sources replaced.
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const NVDAX = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
const balances = new Map<string, bigint>();
let asked: string[] = [];
let lamports: number | null = 12_500_000;
let controls: Record<string, unknown> | null = { canFreeze: true, canPause: true, canMoveAnyBalance: true, transferHookActive: false, frozenByDefault: false, paused: false };

vi.mock("@/lib/adapters/solana-rpc", () => ({
  USDC_MINT_ADDRESS: USDC,
  rawBalances: async (_owner: string, mints: Set<string>) => {
    asked = [...mints];
    return new Map(balances);
  },
  mintUnits: async () => ({ decimals: 8, multiplier: 1.002 }),
  rpcRead: async (method: string) => {
    if (method !== "getBalance") throw new Error(`unexpected ${method}`);
    if (lamports === null) throw new Error("Solana RPC getBalance: HTTP 429");
    return { value: lamports };
  },
  solanaRpc: { controls: async () => controls },
}));
let jupiterPrice: number | null = 128;
vi.mock("@/lib/adapters/jupiter", () => ({ jupiter: { prices: async () => new Map(jupiterPrice == null ? [] : [[NVDAX, { usdPrice: jupiterPrice }]]) } }));
vi.mock("@/lib/mint-watch-store", () => ({ readChanges: async () => [], watchInfo: async () => ({ since: null, last: null }) }));
vi.mock("@/lib/compare", () => ({ getCompare: async () => ({ market: "closed", reference: { priceUsd: 127.5 }, versions: [] }) }));

const { getHoldings } = await import("@/lib/holdings");
const OWNER = "6jZ5cZtcPkCyUea1A9dgtKSLxKTi9rokpEweaufYzADW";

describe("a wallet's stock tokens (lib/holdings.ts)", () => {
  it("reads the stock tokens and the USDC in one pass", async () => {
    balances.clear();
    balances.set(USDC, BigInt(25_500_000));
    const h = await getHoldings(OWNER, new Date());
    expect(asked).toContain(USDC);
    expect(asked).toContain(NVDAX);
    expect(asked).toHaveLength(37); // 36 stock tokens and USDC
    expect(h).toEqual({ owner: OWNER, holdings: [], totalUsd: 0, usdc: 25.5, sol: 0.0125, issuerChanges: [], watchingSince: null });
  });

  it("reads the SOL a buy needs for the network, and says it doesn't know when no node answered", async () => {
    balances.clear();
    lamports = 0;
    expect((await getHoldings(OWNER, new Date())).sol).toBe(0);
    lamports = null;
    expect((await getHoldings(OWNER, new Date())).sol).toBeNull();
    lamports = 12_500_000;
  });

  it("values a holding with the issuer's multiplier and sets it against the estimated close", async () => {
    balances.clear();
    balances.set(NVDAX, BigInt(200_000_000)); // 2 tokens with 8 decimals
    balances.set(USDC, BigInt(0));
    const h = await getHoldings(OWNER, new Date());
    expect(h.usdc).toBe(0);
    expect(h.holdings).toHaveLength(1);
    const [nvda] = h.holdings;
    expect(nvda).toMatchObject({ ticker: "NVDA", symbol: "NVDAx", issuer: "xStocks", priceUsd: 128, market: "closed" });
    expect(nvda.amount).toBeCloseTo(2.004, 6); // 2 tokens × 1.002 shares per token
    expect(nvda.valueUsd).toBeCloseTo(256.512, 6);
    expect(nvda.gapPct).toBeCloseTo((128 / 127.5 - 1) * 100, 6);
    expect(h.totalUsd).toBeCloseTo(256.512, 6);
  });

  it("says what the issuer can do with each holding, read from the mint", async () => {
    balances.clear();
    balances.set(NVDAX, BigInt(200_000_000));
    const h = await getHoldings(OWNER, new Date());
    expect(h.holdings[0].powers).toEqual({ freeze: true, pause: true, move: true });
  });

  it("does not turn an unread mint into \"no powers\"", async () => {
    balances.clear();
    balances.set(NVDAX, BigInt(200_000_000));
    controls = null;
    const h = await getHoldings(OWNER, new Date());
    expect(h.holdings[0].powers).toBeNull();
    controls = { canFreeze: true, canPause: true, canMoveAnyBalance: true, transferHookActive: false, frozenByDefault: false, paused: false };
  });

  it("says what the mint says right now: paused, transfer hook, the issuer's balance adjustment", async () => {
    balances.clear();
    balances.set(NVDAX, BigInt(200_000_000));
    controls = { canFreeze: true, canPause: true, canMoveAnyBalance: true, transferHookActive: true, frozenByDefault: false, paused: true, balanceMultiplier: 1.0028 };
    const [h] = (await getHoldings(OWNER, new Date())).holdings;
    expect(h).toMatchObject({ paused: true, hook: true, multiplier: 1.0028 });
    controls = null;
    expect((await getHoldings(OWNER, new Date())).holdings[0]).toMatchObject({ paused: null, hook: null, multiplier: null });
    controls = { canFreeze: true, canPause: true, canMoveAnyBalance: true, transferHookActive: false, frozenByDefault: false, paused: false };
  });

  it("keeps a holding that has no price right now, instead of hiding it", async () => {
    balances.clear();
    balances.set(NVDAX, BigInt(200_000_000));
    jupiterPrice = null;
    const h = await getHoldings(OWNER, new Date());
    jupiterPrice = 128;
    expect(h.holdings).toHaveLength(1);
    expect(h.holdings[0]).toMatchObject({ symbol: "NVDAx", priceUsd: null, valueUsd: null });
    expect(h.totalUsd).toBe(0);
  });

  it("leaves out dust under one cent", async () => {
    balances.clear();
    balances.set(NVDAX, BigInt(1)); // 0.00000001 tokens
    const h = await getHoldings(OWNER, new Date());
    expect(h.holdings).toEqual([]);
  });
});
