import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/stores/redis", () => ({ kv: {} }));
import { checkUrl, privateIp, publicLookup, sign } from "@/lib/api/webhooks";

// Webhooks only call public https addresses, and every body is signed with the key's own secret.
describe("API webhooks (lib/api/webhooks.ts)", () => {
  it("takes only https addresses on public host names", () => {
    expect(checkUrl("https://hooks.example.io/tadashi")).toBe("https://hooks.example.io/tadashi");
    for (const bad of ["http://hooks.example.io", "https://127.0.0.1/x", "https://[::1]/x", "https://localhost/x", "https://box.local/x", "https://api.internal/x", "https://hooks.example.io:8080/x", "https://user:pw@hooks.example.io/", "ftp://x.io", "not a url", 42, "https://" + "a".repeat(600) + ".io"]) {
      expect(checkUrl(bad), String(bad)).toBeNull();
    }
  });

  it("knows private and loopback addresses", () => {
    for (const ip of ["10.1.2.3", "127.0.0.1", "169.254.169.254", "172.20.0.1", "192.168.1.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "::ffff:a00:1", "64:ff9b::a9fe:a9fe", "2002:a9fe:a9fe::", "ff02::1", "198.18.0.1", "not-an-ip"]) expect(privateIp(ip), ip).toBe(true);
    for (const ip of ["8.8.8.8", "76.76.21.21", "2606:4700::1111"]) expect(privateIp(ip), ip).toBe(false);
  });

  it("the connection itself refuses a name that answers with a private address, even if it was public a moment before", async () => {
    const ask = (answers: string[], all = false) => new Promise<unknown>((ok) => publicLookup(async () => answers.map((address) => ({ address, family: address.includes(":") ? 6 : 4 })))("hooks.example.io", { all }, (err, address) => ok(err ? err.message : address)));
    expect(await ask(["8.8.8.8"])).toBe("8.8.8.8");
    expect(await ask(["8.8.8.8"], true)).toEqual([{ address: "8.8.8.8", family: 4 }]);
    expect(await ask(["169.254.169.254"])).toBe("not a public address");
    expect(await ask(["8.8.8.8", "10.0.0.1"], true)).toBe("not a public address");
    expect(await ask([])).toBe("not a public address");
  });

  it("signs the raw body with HMAC-SHA256, as receivers check it", () => {
    const body = JSON.stringify({ event: "test", at: "2026-12-15T00:00:00.000Z" });
    expect(sign("whsec_abc", body)).toBe(`sha256=${createHmac("sha256", "whsec_abc").update(body).digest("hex")}`);
  });
});
