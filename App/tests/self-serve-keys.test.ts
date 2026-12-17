import { beforeEach, describe, expect, it, vi } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { PublicKey } from "@solana/web3.js";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
const store = new Map<string, string>();
let failSet = false;
vi.mock("@/lib/stores/redis", () => ({
  redisConfigured: () => true,
  kv: {
    get: async (k: string) => store.get(k) ?? null,
    setNx: async (k: string, v: string) => (store.has(k) ? false : (store.set(k, v), true)),
    setNxForever: async (k: string, v: string) => (store.has(k) ? false : (store.set(k, v), true)),
    setForever: async (k: string, v: string) => { if (failSet) throw new Error("down"); store.set(k, v); },
    incr: async (k: string) => { const n = Number(store.get(k) ?? 0) + 1; store.set(k, String(n)); return n; },
    del: async (k: string) => void store.delete(k),
  },
}));

const { selfServeKey, PER_ADDRESS_A_DAY } = await import("@/lib/api/self-serve");
const { keyMessage } = await import("@/lib/api/key-message");
const { signInMessage } = await import("@/lib/aun/sign-in-message");
const { findKey, keyRedisKey, freshKey, saveKey } = await import("@/lib/api/keys");
const { KEY_PATTERN } = await import("@/lib/api/plans");
const { POST } = await import("@/app/api/v1/keys/route");

const newWallet = () => {
  const sk = ed25519.utils.randomSecretKey();
  return { address: new PublicKey(ed25519.getPublicKey(sk)).toBase58(), sign: (m: string) => Buffer.from(ed25519.sign(new TextEncoder().encode(m), sk)).toString("base64") };
};
let tick = Date.parse("2026-12-16T02:00:00Z");
const ask = (w: ReturnType<typeof newWallet>, o: { replace?: boolean; ip?: string } = {}) => {
  const now = new Date((tick += 1000));
  const message = keyMessage(w.address, now.toISOString(), o.replace ?? false);
  return selfServeKey({ address: w.address, message, signature: w.sign(message), replace: o.replace ?? false, ip: o.ip ?? w.address }, now);
};
const got = (r: Awaited<ReturnType<typeof ask>>) => { if (!r.ok) throw new Error(r.code); return r; };

describe("free API keys, one per wallet", () => {
  beforeEach(() => { store.clear(); failSet = false; (globalThis as unknown as { __apiKeys?: Map<string, unknown> }).__apiKeys?.clear(); });

  it("gives a working Trial key and stores only its fingerprint", async () => {
    const w = newWallet();
    const r = got(await ask(w));
    expect(r.key).toMatch(KEY_PATTERN);
    expect(await findKey(r.key)).toMatchObject({ id: r.record.id, plan: "trial", wallet: w.address });
    expect([...store.entries()].flat().join("\n")).not.toContain(r.key);
  });

  it("a second request says the wallet has one; two at once still make a single key", async () => {
    const w = newWallet();
    got(await ask(w));
    expect(await ask(w)).toMatchObject({ ok: false, code: "key-exists" });
    const x = newWallet();
    const both = await Promise.all([ask(x), ask(x)]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect([...store.keys()].filter((k) => k.startsWith("tadashi:apikey:"))).toHaveLength(2);
  });

  it("replacing keeps the id and a paid plan, and the old key stops working", async () => {
    const w = newWallet();
    const a = got(await ask(w));
    await saveKey(keyRedisKey(a.key), { ...a.record, plan: "pro", paidUntil: "2027-01-15T00:00:00.000Z" });
    const b = got(await ask(w, { replace: true }));
    expect(b.replaced).toBe(true);
    expect(b.record).toMatchObject({ id: a.record.id, plan: "pro", paidUntil: "2027-01-15T00:00:00.000Z" });
    expect(await findKey(a.key)).toBeNull();
    expect(await findKey(b.key)).toMatchObject({ id: a.record.id, plan: "pro" });
  });

  it("a key that was switched off can't be replaced to get around it", async () => {
    const w = newWallet();
    const a = got(await ask(w));
    await saveKey(keyRedisKey(a.key), { ...a.record, disabled: true });
    expect(await ask(w, { replace: true })).toMatchObject({ ok: false, code: "key-disabled" });
    expect((await freshKey(keyRedisKey(a.key)))?.disabled).toBe(true);
  });

  it("refuses a signature for something else, for another wallet, too old, or used twice", async () => {
    const w = newWallet();
    const now = new Date((tick += 1000));
    const iso = now.toISOString();
    const base = { address: w.address, replace: false, ip: "1" };
    const aun = signInMessage(w.address, iso);
    expect(await selfServeKey({ ...base, message: aun, signature: w.sign(aun) }, now)).toMatchObject({ code: "bad-signature" });
    const create = keyMessage(w.address, iso, false);
    expect(await selfServeKey({ ...base, replace: true, message: create, signature: w.sign(create) }, now)).toMatchObject({ code: "bad-signature" });
    expect(await selfServeKey({ ...base, message: create, signature: newWallet().sign(create) }, now)).toMatchObject({ code: "bad-signature" });
    expect(await selfServeKey({ ...base, message: create, signature: w.sign(create) }, new Date(now.getTime() + 6 * 60_000))).toMatchObject({ code: "bad-signature" });
    expect((await selfServeKey({ ...base, message: create, signature: w.sign(create) }, now)).ok).toBe(true);
    expect(await selfServeKey({ ...base, message: create, signature: w.sign(create) }, now)).toMatchObject({ code: "already-used" });
  });

  it("the same signature written another way is still the same signature", async () => {
    const w = newWallet();
    const a = got(await ask(w));
    const now = new Date((tick += 1000));
    const message = keyMessage(w.address, now.toISOString(), true);
    const signature = w.sign(message);
    const send = (s: string) => selfServeKey({ address: w.address, message, signature: s, replace: true, ip: "1" }, now);
    const b = got(await send(signature));
    for (const other of [signature.replace(/=+$/, ""), signature.replace(/\+/g, "-").replace(/\//g, "_"), ` ${signature}`]) expect((await send(other)).ok, other).toBe(false);
    expect(await findKey(a.key)).toBeNull();
    expect(await findKey(b.key)).not.toBeNull();
  });

  it("two replacements at once leave a single working key", async () => {
    const w = newWallet();
    const a = got(await ask(w));
    const both = await Promise.all([ask(w, { replace: true }), ask(w, { replace: true })]);
    const made = both.flatMap((r) => (r.ok ? [r.key] : []));
    expect(made).toHaveLength(1);
    expect(both.find((r) => !r.ok)).toMatchObject({ code: "busy" });
    expect(await findKey(a.key)).toBeNull();
    expect([...store.keys()].filter((k) => k.startsWith("tadashi:apikey:"))).toHaveLength(1);
    got(await ask(w, { replace: true })); // and the wallet isn't left locked
  });

  it("one network address gets a few new keys a day, and the address itself isn't stored", async () => {
    for (let i = 0; i < PER_ADDRESS_A_DAY; i++) got(await ask(newWallet(), { ip: "203.0.113.7" }));
    expect(await ask(newWallet(), { ip: "203.0.113.7" })).toMatchObject({ ok: false, code: "daily-limit" });
    got(await ask(newWallet(), { ip: "203.0.113.8" }));
    expect([...store.keys()].join("\n")).not.toContain("203.0.113");
  });

  it("if the key can't be saved, the wallet isn't left taken", async () => {
    const w = newWallet();
    failSet = true;
    await expect(ask(w)).rejects.toThrow();
    failSet = false;
    got(await ask(w));
  });

  it("the endpoint answers with the key once and never caches it", async () => {
    const w = newWallet();
    const message = keyMessage(w.address, new Date().toISOString(), false);
    const post = (b: unknown) => POST(new Request("https://www.tadashi.app/api/v1/keys", { method: "POST", headers: { "x-forwarded-for": "198.51.100.9" }, body: JSON.stringify(b) }));
    const res = await post({ address: w.address, message, signature: w.sign(message) });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toMatchObject({ plan: "trial", callsPerMonth: 500, replaced: false });
    expect((await post({ address: w.address, message, signature: w.sign(message) })).status).toBe(409);
    expect((await post(null)).status).toBe(401);
  });
});
