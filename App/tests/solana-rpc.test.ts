import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The Solana reader against a fake network: public nodes rate-limit, and a rate limit must never read as "no rules".
const calls: string[] = [];
let answers: Record<string, (() => Response)[]> = {};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const MAIN = "https://api.mainnet-beta.solana.com";
const BACKUP = "https://solana-rpc.publicnode.com";

beforeEach(() => {
  calls.length = 0;
  answers = {};
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(url);
    const next = answers[url]?.shift();
    if (!next) throw new TypeError("fetch failed");
    return next();
  });
});
afterEach(() => vi.unstubAllGlobals());

const { rpcRead, solanaRpc, USDC_MINT_ADDRESS, verifyBuy } = await import("@/lib/adapters/solana-rpc");

const mint = (extensions: unknown[], freezeAuthority: string | null = "Fr33ze") => ({ result: { value: { data: { parsed: { info: { decimals: 8, freezeAuthority, extensions } } } } } });

describe("reading Solana (lib/adapters/solana-rpc.ts)", () => {
  it("moves on to the next node when the first one rate-limits with HTTP 429", async () => {
    answers = { [MAIN]: [() => json({}, 429)], [BACKUP]: [() => json({ result: 7 })] };
    expect(await rpcRead<number>("getSlot", [])).toBe(7);
    expect(calls).toEqual([MAIN, BACKUP]);
  });

  it("treats a rate limit sent as HTTP 200 with an error body as a failure, not as an empty answer", async () => {
    answers = { [MAIN]: [() => json({ error: { code: 429, message: "Too many requests" } })], [BACKUP]: [() => json({ result: "ok" })] };
    expect(await rpcRead<string>("getHealth", [])).toBe("ok");
  });

  it("tries a second round before giving up, then throws", async () => {
    answers = { [MAIN]: [() => json({}, 429), () => json({}, 503)], [BACKUP]: [() => json({}, 429)] };
    await expect(rpcRead("getSlot", [])).rejects.toThrow(/Solana RPC getSlot/);
    expect(calls).toHaveLength(4);
  });

  it("reads the issuer's powers from a Token-2022 mint", async () => {
    answers = {
      [MAIN]: [() => json(mint([
        { extension: "defaultAccountState", state: { accountState: "frozen" } },
        { extension: "permanentDelegate", state: { delegate: "De1egate" } },
        { extension: "pausableConfig", state: { paused: false } },
      ]))],
    };
    expect(await solanaRpc.controls("mint-approved")).toEqual({
      mint: "mint-approved", frozenByDefault: true, paused: false, canFreeze: true, canMoveAnyBalance: true, canPause: true, transferHookActive: false, balanceMultiplier: null,
    });
  });

  it("reads the issuer's balance multiplier (dividends added to balances), and a scheduled new one once its time has come", async () => {
    const scaled = (state: object) => json(mint([{ extension: "scaledUiAmountConfig", state }]));
    const past = Math.floor(Date.now() / 1000) - 3600;
    const future = Math.floor(Date.now() / 1000) + 3600;
    answers = {
      [MAIN]: [
        scaled.bind(null, { multiplier: "1.0017", newMultiplier: "1.0028", newMultiplierEffectiveTimestamp: past }),
        scaled.bind(null, { multiplier: "1.0017", newMultiplier: "1.0028", newMultiplierEffectiveTimestamp: future }),
        scaled.bind(null, { multiplier: "1", newMultiplier: "1", newMultiplierEffectiveTimestamp: 0 }),
      ],
    };
    expect((await solanaRpc.controls("mint-scaled-a"))?.balanceMultiplier).toBe(1.0028);
    expect((await solanaRpc.controls("mint-scaled-b"))?.balanceMultiplier).toBe(1.0017);
    expect((await solanaRpc.controls("mint-scaled-c"))?.balanceMultiplier).toBe(1);
  });

  it("a mint without those extensions has no such powers", async () => {
    answers = { [MAIN]: [() => json(mint([], null))] };
    expect(await solanaRpc.controls("mint-plain")).toMatchObject({ frozenByDefault: false, canFreeze: false, canMoveAnyBalance: false, canPause: false });
  });

  it("when no node answers, the read fails loudly instead of saying the token has no rules", async () => {
    answers = { [MAIN]: [() => json({ error: { code: 429 } }), () => json({ error: { code: 429 } })], [BACKUP]: [() => json({}, 429), () => json({}, 429)] };
    await expect(solanaRpc.controls("mint-unread")).rejects.toThrow();
  });

  it("a purchase is tokens in and USDC out; tokens that only moved between wallets don't count", async () => {
    const row = (mint: string, amount: number, owner = "Buyer") => ({ owner, mint, uiTokenAmount: { amount: String(amount) } });
    const tx = (pre: object[], post: object[], signer = "Buyer") => () => json({ result: { meta: { err: null, preTokenBalances: pre, postTokenBalances: post }, transaction: { message: { accountKeys: [{ pubkey: signer, signer: true }] } } } });
    const check = async (t: () => Response) => { answers = { [MAIN]: [t] }; return verifyBuy("sig", "Buyer", "NVDAx"); };
    expect(await check(tx([row(USDC_MINT_ADDRESS, 100)], [row(USDC_MINT_ADDRESS, 40), row("NVDAx", 7)]))).toBe(BigInt(7));
    expect(await check(tx([row(USDC_MINT_ADDRESS, 100)], [row(USDC_MINT_ADDRESS, 100), row("NVDAx", 7)]))).toBeNull();
    expect(await check(tx([row(USDC_MINT_ADDRESS, 100)], [row(USDC_MINT_ADDRESS, 40), row("NVDAx", 7)], "Other"))).toBeNull();
  });
});
