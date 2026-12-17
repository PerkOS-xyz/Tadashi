import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const hashes = new Map<string, Record<string, number>>();
const reports: string[] = [];
let down = false;
let on = true;
vi.mock("@/lib/stores/redis", () => ({
  redisConfigured: () => on,
  usageStore: {
    add: async (rows: { key: string; fields: Record<string, number> }[]) => {
      if (down) throw new Error("Redis 500");
      return rows.map(({ key, fields }) => {
        const h = hashes.get(key) ?? {};
        for (const [f, n] of Object.entries(fields)) h[f] = (h[f] ?? 0) + n;
        hashes.set(key, h);
        return h[Object.keys(fields)[0]];
      });
    },
    read: async (key: string) => hashes.get(key) ?? {},
    keepReport: async (_k: string, v: string) => void reports.push(v),
  },
}));

const m = await import("@/lib/meter");
const ok = () => Promise.resolve(new Response("{}", { status: 200 }));
const today = () => hashes.get(m.dayKey("coingecko", new Date())) ?? {};

beforeEach(() => {
  hashes.clear(); reports.length = 0; down = false; on = true;
  for (const k of ["COINGECKO_MONTHLY_CREDITS", "COINGECKO_DAILY_CREDITS", "VERCEL"]) delete process.env[k];
});

describe("the budget", () => {
  it("keeps a tenth of the plan aside, and a day is a thirtieth of the month unless set", () => {
    expect(m.budgetOf("coingecko")).toEqual({ unit: "credits", month: 450_000, day: 15_000 });
    expect(m.budgetOf("elevenlabs")).toEqual({ unit: "characters", month: 40_000, day: 5_000 });
    process.env.COINGECKO_MONTHLY_CREDITS = "100000";
    expect(m.budgetOf("coingecko")).toEqual({ unit: "credits", month: 90_000, day: 3_000 });
    process.env.COINGECKO_DAILY_CREDITS = "5000";
    expect(m.budgetOf("coingecko").day).toBe(5_000);
  });

  it("stops at the ceiling before calling, even with many calls at once", async () => {
    process.env.COINGECKO_DAILY_CREDITS = "10";
    const call = vi.fn(ok);
    const all = await Promise.allSettled(Array.from({ length: 50 }, () => m.spend("coingecko", "ping", 1, call)));
    expect(call).toHaveBeenCalledTimes(10);
    expect(all.filter((r) => r.status === "rejected" && r.reason instanceof m.OverBudget)).toHaveLength(40);
    expect(today()).toMatchObject({ units: 10, calls: 10, ok: 10, blocked: 40 });
  });

  it("the month's ceiling also stops it, whatever is left of the day", async () => {
    process.env.COINGECKO_MONTHLY_CREDITS = "10";
    process.env.COINGECKO_DAILY_CREDITS = "1000";
    for (let i = 0; i < 9; i++) await m.spend("coingecko", "ping", 1, ok);
    await expect(m.spend("coingecko", "ping", 1, ok)).rejects.toMatchObject({ why: "month" });
  });

  it("a refused or failed call costs nothing, as the provider bills it", async () => {
    await m.spend("coingecko", "ping", 1, async () => new Response("", { status: 429 }));
    await expect(m.spend("coingecko", "ping", 1, async () => { throw new Error("network"); })).rejects.toThrow("network");
    expect(today()).toMatchObject({ units: 0, calls: 2, "fail 429": 1, "fail network": 1 });
  });

  it("on the deployed site, if it can't count it doesn't spend", async () => {
    process.env.VERCEL = "1";
    const call = vi.fn(ok);
    down = true;
    await expect(m.spend("coingecko", "ping", 1, call)).rejects.toMatchObject({ why: "no-count" });
    down = false; on = false;
    vi.mocked(call).mockClear();
    const store = await import("@/lib/stores/redis");
    vi.spyOn(store.usageStore, "add").mockRejectedValueOnce(new Error("not configured"));
    await expect(m.spend("coingecko", "ping", 1, call)).rejects.toMatchObject({ why: "no-count" });
    expect(call).not.toHaveBeenCalled();
  });

  it("an answer is settled at its real cost, above or below what was reserved", async () => {
    const a = await m.reserve("claude", "aun", 1_500);
    await a.settle({ ok: true, units: 400 });
    const b = await m.reserve("claude", "aun", 1_500);
    await b.settle({ ok: true, units: 2_000 });
    expect(hashes.get(m.dayKey("claude", new Date()))?.units).toBe(2_400);
  });

  it("says how close each one is", async () => {
    process.env.COINGECKO_DAILY_CREDITS = "10";
    for (let i = 0; i < 8; i++) await m.spend("coingecko", "ping", 1, ok);
    const s = (await m.budgetStates()).find((x) => x.service === "coingecko")!;
    expect(s).toMatchObject({ today: 8, percent: 80, blocked: 0 });
  });
});

describe("free services", () => {
  it("are counted at once the first time and then in batches, with failures apart", async () => {
    const day = m.dayKey("jupiter", new Date());
    await m.tally("jupiter", "/price/v3", 200);
    expect(hashes.get(day)).toEqual({ calls: 1, ok: 1, "what /price/v3": 1 });
    for (let i = 0; i < 24; i++) await m.tally("jupiter", "/price/v3", 200);
    expect(hashes.get(day)).toMatchObject({ calls: 1 });
    await m.tally("jupiter", "/price/v3", 429);
    expect(hashes.get(day)).toEqual({ calls: 26, ok: 25, "fail 429": 1, "what /price/v3": 26 });
  });

  it("write every call to the payment facilitator at once: checking and charging come seconds apart", async () => {
    for (const path of ["/supported", "/verify", "/settle"]) await m.tally("x402", path, 200);
    expect(hashes.get(m.dayKey("x402", new Date()))).toEqual({ calls: 3, ok: 3, "what /supported": 1, "what /verify": 1, "what /settle": 1 });
  });
});

describe("CoinGecko's own count", () => {
  it("is kept next to ours, with the account and this key apart", async () => {
    process.env.COINGECKO_API_KEY = "k";
    vi.stubGlobal("fetch", async () => Response.json({ plan: "Analyst", monthly_call_credit: 500_000, current_total_monthly_calls: 499_000, api_key_current_total_monthly_calls: 1_200 }));
    await m.spend("coingecko", "ping", 1, ok);
    expect(await m.recordCoingeckoReport()).toMatchObject({ accountUsed: 499_000, keyUsed: 1_200, counted: 2 });
    expect(reports).toHaveLength(1);
    vi.unstubAllGlobals();
  });
});

it("nothing in the app calls a billed service without going through the meter", () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : /\.tsx?$/.test(f) ? [join(dir, f)] : []));
  const bad: string[] = [];
  for (const f of ["lib", "app", "components"].flatMap(files)) {
    const s = readFileSync(f, "utf8");
    // Each line that names a billed address in a fetch must sit inside spend(…).
    s.split("\n").forEach((line, i, all) => {
      if (/fetch\(`?"?(https:\/\/pro-api\.coingecko|https:\/\/api\.(elevenlabs|anthropic))/.test(line) && !/spend\(/.test(line + (all[i - 1] ?? ""))) bad.push(`${f}:${i + 1}`);
    });
    if (/messages\.(create|stream)\(/.test(s) && !/reserve\("claude"/.test(s)) bad.push(f);
    // lib/aun/voice.ts runs in the browser, with a permission that was counted when it was given (scribeToken).
    if (f !== join("lib", "aun", "voice.ts") && /pro-api\.coingecko|api\.elevenlabs/.test(s) && !/@\/lib\/meter|export class OverBudget/.test(s)) bad.push(f);
  }
  expect(bad).toEqual([]);
});
