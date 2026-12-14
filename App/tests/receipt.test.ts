import { describe, expect, it } from "vitest";
import { canonical, sealReceipt, sha256 } from "@/lib/receipt";

describe("receipts (lib/receipt.ts)", () => {
  it("canonical JSON sorts keys, drops undefined and has no whitespace", () => {
    expect(canonical({ b: 1, a: [2, { d: null, c: "x" }], z: undefined })).toBe('{"a":[2,{"c":"x","d":null}],"b":1}');
  });

  it("is the same text whatever the key order, so the fingerprint is stable", () => {
    const one = { ticker: "NVDA", amountUsd: 500, versions: [{ symbol: "NVDAx", shares: 3.89 }] };
    const two = { versions: [{ shares: 3.89, symbol: "NVDAx" }], amountUsd: 500, ticker: "NVDA" };
    expect(canonical(one)).toBe(canonical(two));
    expect(sealReceipt(one).root).toBe(sealReceipt(two).root);
  });

  it("turns numbers JSON can't hold into null instead of breaking the hash", () => {
    expect(canonical({ a: NaN, b: Infinity })).toBe('{"a":null,"b":null}');
  });

  it("the fingerprint is the SHA-256 of the canonical text, and the id its first 12 characters", () => {
    const body = { kind: "tadashi.check", v: 1, ticker: "NVDA" };
    const r = sealReceipt(body);
    expect(r.root).toBe(sha256(canonical(body)));
    expect(r.root).toMatch(/^[0-9a-f]{64}$/);
    expect(r.id).toBe(r.root.slice(0, 12));
    expect(r.anchor).toBeNull();
  });

  it("any change in the body changes the fingerprint", () => {
    expect(sealReceipt({ amountUsd: 500 }).root).not.toBe(sealReceipt({ amountUsd: 501 }).root);
  });

  it("matches what a browser computes with Web Crypto (the Verify button)", async () => {
    const text = canonical({ ticker: "NVDA", amountUsd: 500, note: "acción" });
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    expect(hex).toBe(sha256(text));
  });
});
