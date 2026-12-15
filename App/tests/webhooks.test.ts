import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/stores/redis", () => ({ kv: {} }));
import { checkUrl, privateIp, sign } from "@/lib/api/webhooks";

// Webhooks only call public https addresses, and every body is signed with the key's own secret.
describe("API webhooks (lib/api/webhooks.ts)", () => {
  it("takes only https addresses on public host names", () => {
    expect(checkUrl("https://hooks.example.io/tadashi")).toBe("https://hooks.example.io/tadashi");
    for (const bad of ["http://hooks.example.io", "https://127.0.0.1/x", "https://[::1]/x", "https://localhost/x", "https://box.local/x", "https://api.internal/x", "https://hooks.example.io:8080/x", "https://user:pw@hooks.example.io/", "ftp://x.io", "not a url", 42, "https://" + "a".repeat(600) + ".io"]) {
      expect(checkUrl(bad), String(bad)).toBeNull();
    }
  });

  it("knows private and loopback addresses", () => {
    for (const ip of ["10.1.2.3", "127.0.0.1", "169.254.169.254", "172.20.0.1", "192.168.1.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1"]) expect(privateIp(ip), ip).toBe(true);
    for (const ip of ["8.8.8.8", "76.76.21.21", "2606:4700::1111"]) expect(privateIp(ip), ip).toBe(false);
  });

  it("signs the raw body with HMAC-SHA256, as receivers check it", () => {
    const body = JSON.stringify({ event: "test", at: "2026-12-15T00:00:00.000Z" });
    expect(sign("whsec_abc", body)).toBe(`sha256=${createHmac("sha256", "whsec_abc").update(body).digest("hex")}`);
  });
});
