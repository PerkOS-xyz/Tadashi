import { describe, expect, it, vi } from "vitest";
import { ed25519 } from "@noble/curves/ed25519.js";
import { PublicKey } from "@solana/web3.js";

vi.mock("server-only", () => ({}));
const store = new Map<string, string>();
vi.mock("@/lib/stores/redis", () => ({
  kv: {
    get: async (k: string) => store.get(k) ?? null,
    setNx: async (k: string, v: string) => (store.has(k) ? false : (store.set(k, v), true)),
    setNxForever: async (k: string, v: string) => (store.has(k) ? false : (store.set(k, v), true)),
    setForever: async (k: string, v: string) => void store.set(k, v),
    incr: async (k: string) => { const n = Number(store.get(k) ?? 0) + 1; store.set(k, String(n)); return n; },
    del: async (k: string) => void store.delete(k),
  },
}));

const { authMd } = await import("@/lib/agents/auth-md");
const { selfServeKey } = await import("@/lib/api/self-serve");
const { keyMessage } = await import("@/lib/api/key-message");

const FENCE = "`".repeat(3);
/** The code blocks under a heading, without their fences. */
const blocks = (md: string, heading: string) => {
  const rest = md.slice(md.indexOf(heading));
  return rest.split(FENCE).filter((_, i) => i % 2 === 1).map((b) => b.slice(b.indexOf("\n") + 1).replace(/\n$/, ""));
};

describe("/auth.md", () => {
  const md = authMd();
  const secret = ed25519.utils.randomSecretKey();
  const address = new PublicKey(ed25519.getPublicKey(secret)).toBase58();
  const sign = (m: string) => Buffer.from(ed25519.sign(new TextEncoder().encode(m), secret)).toString("base64");

  it("has the heading agents look for, and claims only the method that exists", () => {
    expect(md).toMatch(/^# Auth\.md/);
    expect(md).toContain("registration_methods_supported: [anonymous, wallet_signature]");
    expect(md).not.toMatch(/tds_[0-9a-f]{40}/);
  });

  it("an agent that follows it to the letter gets a key, and can replace it", async () => {
    const message = blocks(md, "### 1. Build the message")[0].replace("{address}", address).replace("{time}", new Date().toISOString());
    expect(await selfServeKey({ address, message, signature: sign(message), replace: false, ip: "a" })).toMatchObject({ ok: true, replaced: false });
    const second = blocks(md, "## Replace or revoke the credential")[0];
    const replace = message.split("\n").map((line, i) => (i === 1 ? second : line)).join("\n");
    expect(await selfServeKey({ address, message: replace, signature: sign(replace), replace: true, ip: "a" })).toMatchObject({ ok: true, replaced: true });
  });

  it("the code example builds the same message the server checks", () => {
    const code = blocks(md, "In code (Node.js")[0];
    const expression = code.slice(code.indexOf("const message = ") + "const message = ".length, code.indexOf(";\nconst signature"));
    const built = new Function("address", "Date", "return " + expression)(address, class { toISOString() { return "T"; } });
    expect(built).toBe(keyMessage(address, "T", false));
  });
});
