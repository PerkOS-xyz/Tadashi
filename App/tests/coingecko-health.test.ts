import { beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));
const store = new Map<string, string>();
vi.mock("@/lib/stores/redis", () => ({ kv: { get: async (k: string) => store.get(k) ?? null } }));
const { backedUp } = await import("@/lib/health");
const { ownFresh } = await import("@/lib/own-history");
const { SOLANA_STOCKS } = await import("@/lib/registry/solana-versions");

const NOW = Date.parse("2026-12-22T03:00:00Z"), MIN = 60_000;
beforeEach(() => store.clear());

it("CoinGecko down is not a fault while the backup prices keep coming, and is one when they stop", () => {
  expect(backedUp("http-429", { fresh: 10, of: 10 })).toEqual({ level: "ok", code: "on-backup", why: "http-429", backup: "10/10" });
  expect(backedUp("http-429", { fresh: 5, of: 10 }).level).toBe("ok");
  expect(backedUp("http-429", { fresh: 4, of: 10 })).toMatchObject({ level: "down", code: "http-429" });
  expect(backedUp("no-key", { fresh: 0, of: 10 })).toMatchObject({ level: "down", code: "no-key" });
});

it("counts only the stocks whose own price is recent", async () => {
  const [a, b, c] = SOLANA_STOCKS.map((s) => s.ticker);
  store.set(`tadashi:own:15m:${a}`, JSON.stringify([[NOW - 300 * MIN, 1], [NOW - 10 * MIN, 2]]));
  store.set(`tadashi:own:15m:${b}`, JSON.stringify([[NOW - 90 * MIN, 1]]));
  store.set(`tadashi:own:15m:${c}`, JSON.stringify([]));
  expect(await ownFresh(50 * MIN, NOW)).toEqual({ fresh: 1, of: SOLANA_STOCKS.length });
});
