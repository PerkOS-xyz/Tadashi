import { beforeEach, describe, expect, it, vi } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { PublicKey } from "@solana/web3.js";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
const store = new Map<string, string>();
const ttl = new Map<string, number>();
vi.mock("@/lib/stores/redis", () => ({
  redisConfigured: () => true,
  kv: {
    get: async (k: string) => store.get(k) ?? null,
    set: async (k: string, v: string, s: number) => { store.set(k, v); ttl.set(k, s); },
    setNx: async (k: string, v: string) => (store.has(k) ? false : (store.set(k, v), true)),
    setNxForever: async (k: string, v: string) => (store.has(k) ? false : (store.set(k, v), true)),
    setForever: async (k: string, v: string) => void store.set(k, v),
    incr: async (k: string) => { const n = Number(store.get(k) ?? 0) + 1; store.set(k, String(n)); return n; },
    decr: async (k: string) => void store.set(k, String(Number(store.get(k) ?? 0) - 1)),
    del: async (k: string) => void store.delete(k),
  },
}));
process.env.CRON_SECRET = "test-secret";

const id = await import("@/lib/agents/identity");
const { claimMessage } = await import("@/lib/agents/claim-message");
const { findKey, keyRedisKey } = await import("@/lib/api/keys");
const { identify, withApiKey, withKeyFree } = await import("@/lib/api/gate");
const { GUEST_PLAN, GUEST_SECONDS } = await import("@/lib/api/plans");
const { mintForWallet } = await import("@/lib/api/self-serve");
const token = await import("@/app/api/oauth/token/route");
const wellKnown = await import("@/app/api/well-known/[...path]/route");

const wallet = () => {
  const sk = ed25519.utils.randomSecretKey();
  return { address: new PublicKey(ed25519.getPublicKey(sk)).toBase58(), sign: (m: string) => Buffer.from(ed25519.sign(new TextEncoder().encode(m), sk)).toString("base64") };
};
const agent = async (ip = Math.random().toString()) => (await id.registerAgent("Nori's helper", ip))!;
type Agent = Awaited<ReturnType<typeof agent>>;
const adopt = (a: Agent, w: ReturnType<typeof wallet>, over: { code?: string; label?: string } = {}) => {
  const message = claimMessage({ label: over.label ?? a.label, id: a.registration_id, code: a.user_code, address: w.address, isoTime: new Date().toISOString() });
  return id.completeClaim({ token: a.claim_token, code: over.code ?? a.user_code, address: w.address, message, signature: w.sign(message) });
};
const poll = (a: Agent) => { store.delete(`tadashi:agentpoll:${a.registration_id}`); return id.pollClaim(a.claim_token); };
const call = (key: string) => new Request("https://www.tadashi.app/api/v1/tokens", { headers: { authorization: `Bearer ${key}` } });
const good = <T extends { ok: boolean }>(r: T) => { if (!r.ok) throw new Error(JSON.stringify(r)); return r as Extract<T, { ok: true }>; };

beforeEach(() => { store.clear(); ttl.clear(); (globalThis as unknown as { __apiKeys?: Map<string, unknown> }).__apiKeys?.clear(); });

describe("an agent without a wallet", () => {
  it("gets a guest key with the guest limits, that ends by itself", async () => {
    const a = await agent();
    const t = good(await id.exchangeAssertion(a.identity_assertion));
    expect(t.callsPerMonth).toBe(GUEST_PLAN.perMonth);
    const ctx = await identify(call(t.access_token));
    expect(ctx instanceof Response ? null : ctx.plan.id).toBe("guest");
    expect(ttl.get(keyRedisKey(t.access_token))).toBeLessThanOrEqual(GUEST_SECONDS);
    const stored = [...store.entries()].flat().join("\n");
    for (const secret of [t.access_token, a.claim_token, a.user_code, a.identity_assertion]) expect(stored).not.toContain(secret);
  });

  it("asking for the guest key again doesn't give more calls", async () => {
    const a = await agent();
    const one = good(await id.exchangeAssertion(a.identity_assertion));
    for (let i = 0; i < GUEST_PLAN.perMonth; i++) store.set([...store.keys()].find((k) => k.startsWith("tadashi:api:min:")) ?? "x", "0"), await withApiKey(call(one.access_token), async () => ({}));
    const two = good(await id.exchangeAssertion(a.identity_assertion));
    (globalThis as unknown as { __apiKeys?: Map<string, unknown> }).__apiKeys?.clear();
    expect(await findKey(one.access_token)).toBeNull();
    for (const k of store.keys()) if (k.startsWith("tadashi:api:min:")) store.set(k, "0");
    const res = await withApiKey(call(two.access_token), async () => ({}));
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe("quota-exceeded");
  });

  it("can't pay for a plan with a key that ends in a day", async () => {
    const t = good(await id.exchangeAssertion((await agent()).identity_assertion));
    const res = await withKeyFree(call(t.access_token), async () => ({}));
    expect(res.status).toBe(400);
  });

  it("the assertion can't be forged, changed, reused as a key or used after a day", async () => {
    const a = await agent();
    const [h, p, s] = a.identity_assertion.split(".");
    const other = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, "base64url").toString()), sub: "k_00000000" })).toString("base64url");
    const none = Buffer.from(JSON.stringify({ alg: "none", typ: "agent-identity+jwt" })).toString("base64url");
    for (const bad of [`${h}.${other}.${s}`, `${none}.${p}.`, `${h}.${p}.AAAA`, "", "x.y.z"]) expect(await id.exchangeAssertion(bad)).toMatchObject({ ok: false, error: "invalid_grant" });
    expect((await identify(call(a.identity_assertion)) as Response).status).toBe(401);
    expect(await id.exchangeAssertion(a.identity_assertion, new Date(Date.now() + (GUEST_SECONDS + 5) * 1000))).toMatchObject({ ok: false });
  });

  it("one network address registers a few a day", async () => {
    for (let i = 0; i < id.GUESTS_PER_ADDRESS; i++) expect(await id.registerAgent("a", "198.51.100.1")).not.toBeNull();
    expect(await id.registerAgent("a", "198.51.100.1")).toBeNull();
    expect([...store.keys()].join("\n")).not.toContain("198.51.100");
  });
});

describe("a person adopts it", () => {
  it("then the agent gets the wallet's Trial key, once, and the guest key ends", async () => {
    const a = await agent();
    const guest = good(await id.exchangeAssertion(a.identity_assertion));
    expect(await poll(a)).toMatchObject({ ok: false, error: "authorization_pending" });
    expect(await id.pollClaim(a.claim_token)).toMatchObject({ ok: false, error: "slow_down" });
    const w = wallet();
    expect(await id.claimInfo(a.claim_token, a.user_code.toLowerCase().replace("-", " "))).toMatchObject({ ok: true, label: "Nori's helper" });
    good(await adopt(a, w));
    expect(await id.exchangeAssertion(a.identity_assertion)).toMatchObject({ ok: false });
    const key = good(await poll(a));
    expect(key.callsPerMonth).toBe(500);
    expect(await findKey(key.access_token)).toMatchObject({ id: a.registration_id, plan: "trial", wallet: w.address });
    expect((await findKey(key.access_token))?.guest).toBeUndefined();
    expect(store.has(keyRedisKey(guest.access_token))).toBe(false);
    expect((await poll(a)).ok).toBe(false);
    expect(await mintForWallet(w.address, new Date())).toBeNull(); // still one key per wallet
  });

  it("refuses the wrong code, another agent's name, a second owner and a wallet that has a key", async () => {
    const a = await agent();
    const w = wallet();
    expect(await adopt(a, w, { code: "BBBB-BBBB" })).toMatchObject({ ok: false, error: "wrong-code" });
    expect(await adopt(a, w, { label: "Someone else" })).toMatchObject({ ok: false, error: "bad-signature" });
    const b = await agent();
    const forB = claimMessage({ label: b.label, id: b.registration_id, code: b.user_code, address: w.address, isoTime: new Date().toISOString() });
    expect(await id.completeClaim({ token: a.claim_token, code: a.user_code, address: w.address, message: forB, signature: w.sign(forB) })).toMatchObject({ ok: false, error: "bad-signature" });
    good(await adopt(a, w));
    expect(await adopt(a, wallet())).toMatchObject({ ok: false, error: "claimed" });
    good(await poll(a));
    expect(await adopt(b, w)).toMatchObject({ ok: false, error: "key-exists" });
  });

  it("two polls at once hand out a single key", async () => {
    const a = await agent();
    good(await adopt(a, wallet()));
    const both = await Promise.all([poll(a), poll(a)]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
  });
});

describe("what it publishes", () => {
  it("the discovery files name the endpoints that exist, and the token endpoint takes a form", async () => {
    const get = async (path: string) => (await wellKnown.GET(new Request("https://x/"), { params: Promise.resolve({ path: [path] }) })).json();
    const pr = await get("oauth-protected-resource");
    const as = await get("oauth-authorization-server");
    expect(pr.authorization_servers).toEqual([as.issuer]);
    expect(as.agent_auth.identity_types_supported).toEqual(["anonymous"]);
    const { existsSync } = await import("node:fs");
    for (const u of [as.token_endpoint, as.agent_auth.register_uri, as.agent_auth.claim_uri]) expect(existsSync(`app${new URL(u).pathname}/route.ts`)).toBe(true);
    const a = await agent();
    const post = (body: string) => token.POST(new Request("https://x/", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body }));
    const res = await post(new URLSearchParams({ grant_type: id.GRANT_ASSERTION, assertion: a.identity_assertion }).toString());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toMatchObject({ token_type: "Bearer", plan: "guest" });
    expect((await post("grant_type=password")).status).toBe(400);
  });

  it("a label can't carry markup or a fake line into what the person signs", () => {
    expect(id.cleanLabel("Bot\nWallet: x <b>")).toBe("BotWallet x b");
    expect(id.cleanLabel("")).toBe("AI agent");
  });
});
