import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
const store = new Map<string, string>();
const list: string[] = [];
vi.mock("@/lib/stores/redis", () => ({
  redisConfigured: () => true,
  kv: {
    incr: async (k: string) => { const n = Number(store.get(k) ?? 0) + 1; store.set(k, String(n)); return n; },
    get: async (k: string) => store.get(k) ?? null,
    set: async (k: string, v: string) => { store.set(k, v); },
    setNx: async (k: string, v: string) => (store.has(k) ? false : (store.set(k, v), true)),
    setNxForever: async (k: string, v: string) => (store.has(k) ? false : (store.set(k, v), true)),
    del: async (k: string) => { store.delete(k); },
    push: async (_k: string, v: string) => { list.push(v); },
  },
}));

const { challenge, payPerCall, terms } = await import("@/lib/x402/pay-per-call");
const { encode, messageHash, parsePayment, H_REQUIRED, H_RESPONSE, H_SIGNATURE, SOLANA_MAINNET } = await import("@/lib/x402/protocol");
const { TREASURY_WALLET } = await import("@/lib/api/treasury");
const { USDC_MAINNET } = await import("@/lib/api/pay");
type Facilitator = import("@/lib/x402/facilitator").Facilitator;
type Settlement = import("@/lib/x402/protocol").Settlement;

const FEE_PAYER = "CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww";
/** A transaction with one blank signature in front of `n`'s message, as it arrives: the facilitator signs later. */
const tx = (n: number, signature = 0) => Buffer.concat([Buffer.from([1]), Buffer.alloc(64, signature), Buffer.alloc(120, n)]).toString("base64");
const ok = (sig: string): Settlement => ({ success: true, transaction: sig, network: SOLANA_MAINNET, payer: "buyer" });
const fac = (o: Partial<Facilitator> = {}): Facilitator & { settled: number } => {
  const f = { name: "test", settled: 0, feePayer: async () => FEE_PAYER, verify: async () => ({ isValid: true, payer: "buyer" }), settle: async () => { f.settled++; return ok("sig1"); }, ...o };
  return f;
};
const URL_ = "https://www.tadashi.app/api/v1/check?ticker=NVDA";
const R = (await terms(fac()))!;
const pay = (n: number, o: { url?: string; signature?: number; accepted?: object } = {}) =>
  new Request(o.url ?? URL_, { headers: { [H_SIGNATURE]: encode({ x402Version: 2, accepted: { ...R, ...o.accepted }, payload: { transaction: tx(n, o.signature) } }) } });
const answer = async () => ({ body: { verdict: "yes" } });
const header = (r: Response, h: string) => JSON.parse(Buffer.from(r.headers.get(h)!, "base64").toString());

beforeEach(() => { store.clear(); list.length = 0; });

describe("the terms of a paid call (x402 v2)", () => {
  it("ask for a cent of USDC on Solana mainnet, to the treasury", () => {
    expect(R).toEqual({ scheme: "exact", network: SOLANA_MAINNET, amount: "10000", asset: USDC_MAINNET, payTo: TREASURY_WALLET, maxTimeoutSeconds: 60, extra: { feePayer: FEE_PAYER } });
  });

  it("travel in the PAYMENT-REQUIRED header, and the message also says how to get a key", async () => {
    const res = challenge(new Request(URL_), R);
    expect(res.status).toBe(402);
    const pr = header(res, H_REQUIRED);
    expect(pr.x402Version).toBe(2);
    expect(pr.accepts).toEqual([R]);
    expect(pr.resource.url).toBe(URL_);
    expect((await res.json()).error.message).toMatch(/developers#key/);
  });
});

describe("a paid call", () => {
  it("delivers the answer once it is settled, and writes the payment down", async () => {
    const f = fac();
    const res = await payPerCall(pay(1), R, answer, f);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ verdict: "yes" });
    expect(header(res, H_RESPONSE)).toEqual(ok("sig1"));
    expect(JSON.parse(list[0])).toMatchObject({ signature: "sig1", amount: "10000", path: "/api/v1/check" });
  });

  it("charges nothing when there is no answer to give", async () => {
    const f = fac();
    expect((await payPerCall(pay(1), R, async () => Response.json({}, { status: 404 }), f)).status).toBe(404);
    await expect(payPerCall(pay(1), R, async () => { throw new Error("bug"); }, f)).rejects.toThrow();
    expect(f.settled).toBe(0);
    expect((await payPerCall(pay(1), R, answer, f)).status).toBe(200); // the payment was never used: it still works
  });

  it("gives the same answer to the same payment, and never a second one", async () => {
    const f = fac();
    let worked = 0;
    const once = async () => { worked++; return { body: { n: worked } }; };
    await payPerCall(pay(1), R, once, f);
    expect(await (await payPerCall(pay(1), R, once, f)).json()).toEqual({ n: 1 });
    // The fee payer's signature is blank when it arrives: filling it with noise doesn't make it another payment.
    expect((await payPerCall(pay(1, { signature: 7, url: "https://www.tadashi.app/api/v1/tokens" }), R, once, f)).status).toBe(402);
    expect([worked, f.settled]).toEqual([1, 1]);
  });

  it("a payment sent again after its answer was forgotten doesn't buy another one", async () => {
    const f = fac();
    await payPerCall(pay(1), R, answer, f);
    for (const k of store.keys()) if (k.startsWith("tadashi:x402:pay:")) store.delete(k);
    expect((await payPerCall(pay(1), R, answer, f)).status).toBe(402);
    expect(list).toHaveLength(1);
  });

  it("two calls at once with one payment work out one answer", async () => {
    const f = fac();
    const [a, b] = await Promise.all([payPerCall(pay(1), R, answer, f), payPerCall(pay(1), R, answer, f)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(f.settled).toBe(1);
  });

  it("one transaction on Solana pays for one thing, also if a plan already counted it", async () => {
    store.set("tadashi:api:paid:sig1", "k_1");
    expect((await payPerCall(pay(1), R, answer, fac())).status).toBe(402);
  });

  it("keeps the answer back while nobody knows whether the payment went through, and hands it over when it did", async () => {
    let n = 0;
    const f = fac({ settle: async () => { if (n++ === 0) throw new Error("timeout"); return ok("sig1"); } });
    const first = await payPerCall(pay(1), R, answer, f);
    expect(first.status).toBe(402);
    expect(header(first, H_RESPONSE).errorReason).toBe("settlement_pending");
    expect(JSON.stringify(await first.json())).not.toContain("verdict");
    // Two retries at once: both are the same payment, so both get the answer, and it is counted once.
    const again = await Promise.all([payPerCall(pay(1), R, answer, f), payPerCall(pay(1), R, answer, f)]);
    expect(again.map((r) => r.status)).toEqual([200, 200]);
    expect(list).toHaveLength(1);
  });

  it("delivers nothing if the payment fails, is for other terms, or isn't a payment", async () => {
    const failed = await payPerCall(pay(1), R, answer, fac({ settle: async () => ({ success: false, transaction: "", network: SOLANA_MAINNET, errorReason: "insufficient_funds" }) }));
    expect(failed.status).toBe(402);
    expect((await failed.json()).verdict).toBeUndefined();
    expect((await payPerCall(pay(2), R, answer, fac({ verify: async () => ({ isValid: false, invalidReason: "expired" }) }))).status).toBe(402);
    for (const accepted of [{ amount: "1" }, { payTo: FEE_PAYER }, { network: "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1" }, { asset: FEE_PAYER }]) expect((await payPerCall(pay(3, { accepted }), R, answer, fac())).status).toBe(402);
    expect((await payPerCall(new Request(URL_, { headers: { [H_SIGNATURE]: "abc" } }), R, answer, fac())).status).toBe(400);
    expect(list).toHaveLength(0);
  });

  it("says so, and charges nothing, when the facilitator doesn't answer", async () => {
    expect((await payPerCall(pay(1), R, answer, fac({ verify: async () => { throw new Error("down"); } }))).status).toBe(503);
    expect(store.has(`tadashi:x402:pay:${messageHash(tx(1))}`)).toBe(false);
  });
});

describe("reading a payment", () => {
  it("accepts only x402 v2 with a Solana transaction", () => {
    const good = { x402Version: 2, accepted: R, payload: { transaction: tx(1) } };
    expect(parsePayment(encode(good))).toBeTruthy();
    for (const bad of [{ ...good, x402Version: 1 }, { ...good, accepted: undefined }, { ...good, payload: {} }, { ...good, payload: { transaction: "??" } }, null, []]) expect(parsePayment(encode(bad))).toBeNull();
    expect(parsePayment("x".repeat(20_000))).toBeNull();
  });
});
