import { PublicKey } from "@solana/web3.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Paying for a plan in USDC on Solana, with Redis as a Map and Solana answering what each test puts on "the chain".
const store = new Map<string, string>();
const lists = new Map<string, string[]>();
vi.mock("@/lib/stores/redis", () => ({
  redisConfigured: () => true,
  kv: {
    incr: async (k: string) => { const n = Number(store.get(k) ?? 0) + 1; store.set(k, String(n)); return n; },
    decr: async (k: string) => { store.set(k, String(Number(store.get(k) ?? 0) - 1)); },
    get: async (k: string) => store.get(k) ?? null,
    set: async (k: string, v: string) => { store.set(k, v); },
    setForever: async (k: string, v: string) => { if (saveFails) throw new Error("Redis 500"); store.set(k, v); },
    setNx: async (k: string, v: string) => (store.has(k) ? false : (store.set(k, v), true)),
    setNxForever: async (k: string, v: string) => (store.has(k) ? false : (store.set(k, v), true)),
    del: async (k: string) => { store.delete(k); },
    push: async (k: string, v: string) => { lists.set(k, [...(lists.get(k) ?? []), v]); },
    keys: async () => [...store.keys()],
  },
}));
vi.mock("next/server", () => ({ connection: async () => {} }));

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const TREASURY = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";
const OTHER = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";

interface ChainTx { signature: string; reference: string; to: string; usdc: number; mint?: string; failed?: boolean; before?: number }
let chain: ChainTx[] = [];
let saveFails = false;
let rpcDown = false;
let transactionsRead = 0;
const units = (n: number) => String(Math.round(n * 1e6));
vi.mock("@/lib/adapters/solana-rpc", () => ({
  rpcRead: async (method: string, params: unknown[]) => {
    if (rpcDown) throw new Error("Solana RPC getSignaturesForAddress: HTTP 429");
    // Newest first, as Solana returns them.
    if (method === "getSignaturesForAddress") return chain.filter((t) => t.reference === params[0]).map((t) => ({ signature: t.signature, err: t.failed ? { InstructionError: [0, "Custom"] } : null })).reverse();
    if (method === "getTransaction") {
      transactionsRead++;
      const t = chain.find((x) => x.signature === params[0]);
      if (!t) return null;
      const row = (amount: number) => ({ accountIndex: 2, mint: t.mint ?? USDC, owner: t.to, uiTokenAmount: { amount: units(amount), decimals: 6 } });
      const payer = (amount: number) => ({ accountIndex: 1, mint: t.mint ?? USDC, owner: "payer", uiTokenAmount: { amount: units(amount), decimals: 6 } });
      const before = t.before ?? 1000;
      return { blockTime: 1797280000, transaction: { message: { accountKeys: [{ pubkey: "payer" }, { pubkey: t.reference }] } }, meta: { err: t.failed ? { InstructionError: [0, "Custom"] } : null, preTokenBalances: [payer(5000), row(before)], postTokenBalances: [payer(5000 - t.usdc), row(before + t.usdc)] } };
    }
    throw new Error(`unexpected ${method}`);
  },
}));

const { base58, chainPayments, extendPaidUntil, isAddress, monthsFor, payReference, solanaPayUrl, tokenReceived, toUsd } = await import("@/lib/api/pay");
const { billingInfo, confirmPayment, paidKey, PAYMENTS_LIST, TREASURY_WALLET, treasuryWallet } = await import("@/lib/api/billing");
const { ApiError, identify, withApiKey } = await import("@/lib/api/gate");
const { keyRedisKey, paidTimeOver, parseRecord, planInForce } = await import("@/lib/api/keys");
const { PLANS } = await import("@/lib/api/plans");
const { openApiSpec } = await import("@/lib/api/openapi");

const NOW = new Date("2026-12-14T20:00:00.000Z");
const DAY = 86_400_000;
let seq = 0;
function addKey(plan: "trial" | "starter" | "pro", o: { paidUntil?: string } = {}) {
  const raw = "tds_" + String(++seq).padStart(40, "0");
  const id = `k_${String(seq).padStart(8, "0")}`;
  store.set(keyRedisKey(raw), JSON.stringify({ id, name: "Test customer", plan, createdAt: "2026-12-01T00:00:00.000Z", ...o }));
  return { raw, id, redisKey: keyRedisKey(raw) };
}
const request = (raw: string) => new Request("https://www.tadashi.app/api/v1/billing", { headers: { authorization: `Bearer ${raw}` } });
async function ctxOf(raw: string) {
  const ctx = await identify(request(raw));
  if (ctx instanceof Response) throw new Error(`refused: ${ctx.status}`);
  return ctx;
}
const stored = (redisKey: string) => parseRecord(store.get(redisKey) ?? null)!;
const pay = (id: string, signature: string, usdc: number, o: Partial<ChainTx> = {}) => chain.push({ signature, reference: payReference(id), to: TREASURY, usdc, ...o });

beforeEach(() => {
  store.clear();
  lists.clear();
  chain = [];
  rpcDown = false;
  saveFails = false;
  transactionsRead = 0;
  process.env.TADASHI_TREASURY_WALLET = TREASURY;
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  delete (globalThis as { __apiKeys?: unknown }).__apiKeys;
  delete (globalThis as { __apiRefused?: unknown }).__apiRefused;
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env.TADASHI_TREASURY_WALLET;
});

describe("the pieces of a payment (lib/api/pay.ts)", () => {
  it("writes bytes as Solana writes addresses", () => {
    expect(base58(new Uint8Array(32))).toBe("11111111111111111111111111111111");
    for (const seed of [1, 7, 200, 255]) {
      const bytes = Uint8Array.from({ length: 32 }, (_, i) => (i === 0 && seed === 7 ? 0 : (seed * (i + 3)) % 256));
      expect(base58(bytes)).toBe(new PublicKey(bytes).toBase58());
    }
  });

  it("gives each key its own payment reference: a valid address that is always the same for that key", () => {
    const a = payReference("k_0000000a");
    expect(a).toBe(payReference("k_0000000a"));
    expect(a).not.toBe(payReference("k_0000000b"));
    expect(isAddress(a)).toBe(true);
    expect(new PublicKey(a).toBytes()).toHaveLength(32);
  });

  it("builds the Solana Pay link a wallet reads: who, how much USDC, and the reference", () => {
    const url = solanaPayUrl({ recipient: TREASURY, amountUsd: 49, reference: "Ref111", label: "Tadashi API", message: "Starter plan, 30 days", memo: "tadashi:k_1:starter" });
    expect(url).toBe(`solana:${TREASURY}?amount=49&spl-token=${USDC}&reference=Ref111&label=Tadashi%20API&message=Starter%20plan%2C%2030%20days&memo=tadashi%3Ak_1%3Astarter`);
  });

  it("reads what a wallet received from the balances before and after the transaction", () => {
    const row = (owner: string, amount: string, mint = USDC) => ({ mint, owner, uiTokenAmount: { amount } });
    const tx = { meta: { err: null, preTokenBalances: [row("payer", "500000000"), row(TREASURY, "1000000")], postTokenBalances: [row("payer", "451000000"), row(TREASURY, "50000000")] } };
    expect(tokenReceived(tx, TREASURY, USDC)).toBe(BigInt(49_000_000));
    expect(toUsd(tokenReceived(tx, TREASURY, USDC))).toBe(49);
    // The payer lost USDC, someone else got nothing, and another token doesn't count.
    expect(tokenReceived(tx, "payer", USDC)).toBe(BigInt(0));
    expect(tokenReceived(tx, OTHER, USDC)).toBe(BigInt(0));
    expect(tokenReceived(tx, TREASURY, "So11111111111111111111111111111111111111112")).toBe(BigInt(0));
    // The treasury's USDC account was created in this same transaction: no balance before.
    expect(tokenReceived({ meta: { err: null, preTokenBalances: [], postTokenBalances: [row(TREASURY, "49000000")] } }, TREASURY, USDC)).toBe(BigInt(49_000_000));
    // A failed transaction, or one that could not be read, paid nothing.
    expect(tokenReceived({ meta: { ...tx.meta, err: { InstructionError: [0, "Custom"] } } }, TREASURY, USDC)).toBe(BigInt(0));
    expect(tokenReceived(null, TREASURY, USDC)).toBe(BigInt(0));
    expect(tokenReceived({ meta: null }, TREASURY, USDC)).toBe(BigInt(0));
  });

  it("counts whole payments of the price: a cent short is not a payment", () => {
    const raw = (usd: number) => BigInt(Math.round(usd * 1e6));
    expect(monthsFor(raw(49), 49)).toBe(1);
    expect(monthsFor(raw(48.99), 49)).toBe(0);
    expect(monthsFor(raw(98), 49)).toBe(2);
    expect(monthsFor(raw(149), 149)).toBe(1);
    expect(monthsFor(raw(148.999999), 149)).toBe(0);
    expect(monthsFor(raw(500), 0)).toBe(0);
  });

  it("adds 30 days per payment, on top of time left on the same plan", () => {
    const iso = (ms: number) => new Date(ms).toISOString();
    const t = NOW.getTime();
    expect(extendPaidUntil(undefined, false, 1, NOW)).toBe(iso(t + 30 * DAY));
    expect(extendPaidUntil(undefined, true, 2, NOW)).toBe(iso(t + 60 * DAY));
    // Ten days left on the same plan: they are kept.
    expect(extendPaidUntil(iso(t + 10 * DAY), true, 1, NOW)).toBe(iso(t + 40 * DAY));
    // The paid time ended last week: the new time starts now, not last week.
    expect(extendPaidUntil(iso(t - 7 * DAY), true, 1, NOW)).toBe(iso(t + 30 * DAY));
    // A payment for a different plan starts that plan now.
    expect(extendPaidUntil(iso(t + 10 * DAY), false, 1, NOW)).toBe(iso(t + 30 * DAY));
  });

  it("finds a reference's payments oldest first, leaves out failed ones, and fails loudly when Solana doesn't answer", async () => {
    const { rpcRead } = await import("@/lib/adapters/solana-rpc");
    pay("k_a", "sig1", 49);
    pay("k_a", "sig2", 49, { failed: true });
    pay("k_a", "sig3", 149);
    pay("k_a", "sig4", 49, { to: OTHER });
    pay("k_b", "sig5", 49);
    const { payments: found } = await chainPayments(rpcRead, payReference("k_a"), TREASURY);
    expect(found.map((p) => [p.signature, toUsd(p.raw)])).toEqual([["sig1", 49], ["sig3", 149]]);
    expect((await chainPayments(rpcRead, payReference("k_a"), TREASURY, { skip: async (s) => s === "sig1" })).payments.map((p) => p.signature)).toEqual(["sig3"]);
    rpcDown = true;
    await expect(chainPayments(rpcRead, payReference("k_a"), TREASURY)).rejects.toThrow();
  });
});

describe("a plan's paid time (lib/api/keys.ts, lib/api/gate.ts)", () => {
  it("applies the paid plan while it is paid, and the Trial limits once the time is over", () => {
    const future = new Date(NOW.getTime() + DAY).toISOString();
    const past = new Date(NOW.getTime() - DAY).toISOString();
    expect(planInForce({ plan: "pro", paidUntil: future }, NOW)).toBe("pro");
    expect(planInForce({ plan: "pro", paidUntil: past }, NOW)).toBe("trial");
    expect(paidTimeOver({ plan: "pro", paidUntil: past }, NOW)).toBe(true);
    // A plan given by hand has no end.
    expect(planInForce({ plan: "starter" }, NOW)).toBe("starter");
    expect(paidTimeOver({ plan: "trial" }, NOW)).toBe(false);
  });

  it("answers with the Trial limits in the headers when a paid plan's time ran out", async () => {
    const over = addKey("pro", { paidUntil: new Date(NOW.getTime() - DAY).toISOString() });
    const res = await withApiKey(request(over.raw), async () => ({ ok: true }));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-tadashi-plan")).toBe("trial");
    expect(res.headers.get("x-quota-limit")).toBe(String(PLANS.trial.perMonth));
    const paid = addKey("pro", { paidUntil: new Date(NOW.getTime() + DAY).toISOString() });
    expect((await withApiKey(request(paid.raw), async () => ({ ok: true }))).headers.get("x-quota-limit")).toBe(String(PLANS.pro.perMonth));
  });
});

describe("paying for a plan (lib/api/billing.ts)", () => {
  it("says what to send and where, with this key's reference in each link", async () => {
    const k = addKey("trial");
    const info = billingInfo(await ctxOf(k.raw));
    expect(info.pay).toMatchObject({ on: true, network: "solana-mainnet", token: "USDC", mint: USDC, recipient: TREASURY, reference: payReference(k.id), daysPerPayment: 30 });
    const plans = (info.pay as { plans?: { id: string; priceUsd: number; solanaPay: string }[] }).plans ?? [];
    expect(plans.map((p) => [p.id, p.priceUsd])).toEqual([["starter", 49], ["pro", 149]]);
    for (const p of plans) expect(p.solanaPay).toContain(`solana:${TREASURY}?amount=${p.priceUsd}&spl-token=${USDC}&reference=${payReference(k.id)}`);
    expect(info).toMatchObject({ plan: "trial", paidUntil: null, paidTimeOver: false, limitsInForce: "trial" });
  });

  it("pays PerkOS's treasury wallet unless another one is configured", () => {
    delete process.env.TADASHI_TREASURY_WALLET;
    expect(treasuryWallet()).toBe("4uremahnJMbAiKJZV5zmftaYhjc78hX2jcGvtPqh2txv");
    expect(new PublicKey(TREASURY_WALLET).toBase58()).toBe(TREASURY_WALLET);
    process.env.TADASHI_TREASURY_WALLET = "";
    expect(treasuryWallet()).toBe(TREASURY_WALLET);
    process.env.TADASHI_TREASURY_WALLET = TREASURY;
    expect(treasuryWallet()).toBe(TREASURY);
  });

  it("is off, and says so, when the configured treasury is not an address (\"off\", a typo)", async () => {
    const k = addKey("trial");
    for (const bad of ["off", "not-an-address", "0x52908400098527886E0F7030069857D2E4169EE7"]) {
      process.env.TADASHI_TREASURY_WALLET = bad;
      expect(treasuryWallet()).toBeNull();
      expect(billingInfo(await ctxOf(k.raw)).pay).toMatchObject({ on: false });
      await expect(confirmPayment(await ctxOf(k.raw), "starter")).rejects.toMatchObject({ code: "payments-off" });
    }
  });

  it("switches the plan on for 30 days when the payment is on Solana, and keeps a record of it", async () => {
    const k = addKey("trial");
    pay(k.id, "sigA", 49);
    const out = await confirmPayment(await ctxOf(k.raw), "starter");
    const until = new Date(NOW.getTime() + 30 * DAY).toISOString();
    expect(out).toMatchObject({ credited: [{ signature: "sigA", amountUsd: 49, months: 1 }], unmatched: [], plan: "starter", paidUntil: until, paidTimeOver: false });
    expect(stored(k.redisKey)).toMatchObject({ id: k.id, plan: "starter", paidUntil: until, name: "Test customer" });
    expect(JSON.parse(lists.get(PAYMENTS_LIST)![0])).toMatchObject({ keyId: k.id, plan: "starter", months: 1, amountUsd: 49, signature: "sigA", paidUntil: until });
    expect(store.has(paidKey("sigA"))).toBe(true);
    // The very next call already runs with the paid plan's limits.
    expect((await withApiKey(request(k.raw), async () => ({ ok: true }))).headers.get("x-tadashi-plan")).toBe("starter");
  });

  it("never counts the same payment twice, and doesn't read it from Solana again", async () => {
    const k = addKey("trial");
    pay(k.id, "sigA", 49);
    await confirmPayment(await ctxOf(k.raw), "starter");
    const read = transactionsRead;
    const again = await confirmPayment(await ctxOf(k.raw), "starter");
    expect(again.credited).toEqual([]);
    expect(again.message).toContain("No new payment");
    expect(transactionsRead).toBe(read);
    expect(stored(k.redisKey).paidUntil).toBe(new Date(NOW.getTime() + 30 * DAY).toISOString());
    expect(lists.get(PAYMENTS_LIST)).toHaveLength(1);
  });

  it("pays for two periods with twice the price, and adds a later payment to the time left", async () => {
    const k = addKey("trial");
    pay(k.id, "sigA", 98);
    expect((await confirmPayment(await ctxOf(k.raw), "starter")).credited).toEqual([{ signature: "sigA", amountUsd: 98, months: 2 }]);
    expect(stored(k.redisKey).paidUntil).toBe(new Date(NOW.getTime() + 60 * DAY).toISOString());
    pay(k.id, "sigB", 49);
    await confirmPayment(await ctxOf(k.raw), "starter");
    expect(stored(k.redisKey).paidUntil).toBe(new Date(NOW.getTime() + 90 * DAY).toISOString());
  });

  it("doesn't count a payment that is less than the plan asked for, and leaves it for the right plan", async () => {
    const k = addKey("trial");
    pay(k.id, "sigA", 49);
    const wrong = await confirmPayment(await ctxOf(k.raw), "pro");
    expect(wrong.credited).toEqual([]);
    expect(wrong.unmatched).toEqual([{ signature: "sigA", amountUsd: 49, why: "less than the Pro price of 149 USDC" }]);
    expect(stored(k.redisKey).plan).toBe("trial");
    expect(store.has(paidKey("sigA"))).toBe(false);
    const right = await confirmPayment(await ctxOf(k.raw), "starter");
    expect(right.credited).toHaveLength(1);
    expect(stored(k.redisKey).plan).toBe("starter");
  });

  it("ignores what isn't a payment for this key: another key's reference, another wallet, another token, a failed transaction, a cent short", async () => {
    const k = addKey("trial");
    const other = addKey("trial");
    pay(other.id, "sig1", 49);
    pay(k.id, "sig2", 49, { to: OTHER });
    pay(k.id, "sig3", 49, { mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" });
    pay(k.id, "sig4", 49, { failed: true });
    pay(k.id, "sig5", 48.99);
    const out = await confirmPayment(await ctxOf(k.raw), "starter");
    expect(out.credited).toEqual([]);
    expect(out.unmatched.map((u) => u.signature)).toEqual(["sig5"]);
    expect(stored(k.redisKey).plan).toBe("trial");
    // The other customer's payment is still theirs to confirm.
    expect((await confirmPayment(await ctxOf(other.raw), "starter")).credited).toHaveLength(1);
  });

  it("moving from Starter to Pro starts Pro now; the time left on Starter is not carried", async () => {
    const k = addKey("starter", { paidUntil: new Date(NOW.getTime() + 20 * DAY).toISOString() });
    pay(k.id, "sigA", 149);
    await confirmPayment(await ctxOf(k.raw), "pro");
    expect(stored(k.redisKey)).toMatchObject({ plan: "pro", paidUntil: new Date(NOW.getTime() + 30 * DAY).toISOString() });
  });

  it("changes nothing when Solana doesn't answer, and never says 'no payment' in that case", async () => {
    const k = addKey("trial");
    pay(k.id, "sigA", 49);
    rpcDown = true;
    await expect(confirmPayment(await ctxOf(k.raw), "starter")).rejects.not.toBeInstanceOf(ApiError);
    expect(stored(k.redisKey).plan).toBe("trial");
    expect(store.has(paidKey("sigA"))).toBe(false);
    // The lock is released: once Solana answers, the same payment is counted.
    rpcDown = false;
    expect((await confirmPayment(await ctxOf(k.raw), "starter")).credited).toHaveLength(1);
  });

  it("finds the payment however many empty transactions someone else puts on its reference afterwards", async () => {
    const k = addKey("trial");
    pay(k.id, "sigA", 49);
    for (let i = 0; i < 60; i++) pay(k.id, `junk${i}`, 0);
    expect((await confirmPayment(await ctxOf(k.raw), "starter")).credited).toHaveLength(1);
    // The next month's payment is behind them: the customer is told to name it, and then it counts, once.
    pay(k.id, "sigB", 49);
    const lost = await confirmPayment(await ctxOf(k.raw), "starter");
    expect(lost.credited).toEqual([]);
    expect(lost.message).toContain("signature");
    expect((await confirmPayment(await ctxOf(k.raw), "starter", "sigB")).credited).toHaveLength(1);
    expect((await confirmPayment(await ctxOf(k.raw), "starter", "sigB")).credited).toEqual([]);
  });

  it("naming another key's payment doesn't claim it", async () => {
    const k = addKey("trial"), other = addKey("trial");
    pay(other.id, "sigO", 49);
    expect((await confirmPayment(await ctxOf(k.raw), "starter", "sigO")).credited).toEqual([]);
    expect((await confirmPayment(await ctxOf(other.raw), "starter", "sigO")).credited).toHaveLength(1);
  });

  it("if the plan can't be saved, the payment isn't used up", async () => {
    const k = addKey("trial");
    pay(k.id, "sigA", 49);
    const ctx = await ctxOf(k.raw);
    saveFails = true;
    await expect(confirmPayment(ctx, "starter")).rejects.toThrow();
    saveFails = false;
    expect((await confirmPayment(ctx, "starter")).credited).toHaveLength(1);
  });

  it("runs one confirmation at a time per key", async () => {
    const k = addKey("trial");
    store.set(`tadashi:api:billing-lock:${k.id}`, "1");
    await expect(confirmPayment(await ctxOf(k.raw), "starter")).rejects.toMatchObject({ code: "busy" });
  });

  it("keeps a key that was switched off switched off after a payment", async () => {
    const k = addKey("trial");
    pay(k.id, "sigA", 49);
    const ctx = await ctxOf(k.raw);
    store.set(k.redisKey, JSON.stringify({ ...stored(k.redisKey), disabled: true }));
    await confirmPayment(ctx, "starter");
    expect(stored(k.redisKey)).toMatchObject({ plan: "starter", disabled: true });
  });

  it("is described in the OpenAPI file with the plans that can be paid for", () => {
    const spec = JSON.parse(JSON.stringify(openApiSpec()));
    expect(spec.paths["/api/v1/billing/confirm"].post.requestBody.content["application/json"].schema.properties.plan.enum).toEqual(["starter", "pro"]);
    expect(spec.paths["/api/v1/billing"].get.description).toContain("USDC on Solana");
  });
});
