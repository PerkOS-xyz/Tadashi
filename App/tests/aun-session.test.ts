import { beforeAll, describe, expect, it, vi } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { PublicKey } from "@solana/web3.js";

const used = new Set<string>();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/stores/redis", () => ({ redisConfigured: () => true, kv: { incr: async () => 1, setNx: async (k: string) => (used.has(k) ? false : (used.add(k), true)) } }));
vi.mock("next/server", () => ({ connection: async () => {} }));

const { verifySignIn, sessionValue, sessionWallet } = await import("@/lib/aun/session");
const { signInMessage } = await import("@/lib/aun/sign-in-message");

const secretKey = ed25519.utils.randomSecretKey();
const address = new PublicKey(ed25519.getPublicKey(secretKey)).toBase58();
const sign = (m: string) => Buffer.from(ed25519.sign(new TextEncoder().encode(m), secretKey)).toString("base64");
const withCookie = (v: string) => new Request("https://www.tadashi.app/api/aun", { headers: { cookie: `x=1; aun_s=${encodeURIComponent(v)}` } });

beforeAll(() => { process.env.CRON_SECRET = "test-secret"; });

describe("Aun sign-in", () => {
  it("accepts the wallet's own recent signature of the exact message, and nothing else", () => {
    const now = Date.now();
    const msg = signInMessage(address, new Date(now).toISOString());
    expect(verifySignIn(address, msg, sign(msg), now)).toBe(true);
    // another wallet's address with this signature, an edited message, an old one
    const other = new PublicKey(ed25519.getPublicKey(ed25519.utils.randomSecretKey())).toBase58();
    expect(verifySignIn(other, msg, sign(msg), now)).toBe(false);
    expect(verifySignIn(address, msg + " ", sign(msg + " "), now)).toBe(false);
    const old = signInMessage(address, new Date(now - 10 * 60_000).toISOString());
    expect(verifySignIn(address, old, sign(old), now)).toBe(false);
    expect(verifySignIn(address, msg, "AAAA", now)).toBe(false);
  });

  it("a signature signs in once, however it is written", async () => {
    const { POST } = await import("@/app/api/aun/session/route");
    const message = signInMessage(address, new Date().toISOString());
    const signature = sign(message);
    const send = (s: string) => POST(new Request("https://www.tadashi.app/api/aun/session", { method: "POST", body: JSON.stringify({ address, message, signature: s }) }));
    expect((await send(signature)).status).toBe(200);
    expect((await send(signature)).status).toBe(401);
    expect((await send(signature.replace(/=+$/, ""))).status).toBe(401);
  });

  it("a session cookie names its wallet for 7 days and can't be forged or moved to another wallet", () => {
    const now = Date.now();
    const v = sessionValue(address, now)!;
    expect(sessionWallet(withCookie(v), now)).toBe(address);
    expect(sessionWallet(withCookie(v), now + 8 * 86_400_000)).toBeNull();
    const [, exp, mac] = v.split(".");
    const other = new PublicKey(ed25519.getPublicKey(ed25519.utils.randomSecretKey())).toBase58();
    expect(sessionWallet(withCookie(`${other}.${exp}.${mac}`), now)).toBeNull();
    expect(sessionWallet(new Request("https://x/"), now)).toBeNull();
  });

  it("Aun's paid routes answer 401 without a signed-in wallet", async () => {
    process.env.ELEVENLABS_API_KEY = "k";
    const post = (body: unknown) => new Request("https://www.tadashi.app/api/aun", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" }, body: JSON.stringify(body) });
    for (const mod of ["@/app/api/aun/route", "@/app/api/aun/speak/route", "@/app/api/aun/token/route"]) {
      const { POST } = await import(mod);
      expect((await POST(post({ text: "hola", lang: "es" }))).status).toBe(401);
    }
  }, 30_000); // loads the three routes with everything they import
});
