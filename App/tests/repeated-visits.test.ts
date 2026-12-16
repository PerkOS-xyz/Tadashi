import { beforeEach, describe, expect, it, vi } from "vitest";
import { breaker } from "@/lib/breaker";
import { NotNow, putShared, shared } from "@/lib/shared-cache";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
const store = new Map<string, string>();
let redisUp = true;
const up = () => { if (!redisUp) throw new Error("redis down"); };
const kv = {
  incr: async (k: string) => { up(); const n = Number(store.get(k) ?? 0) + 1; store.set(k, String(n)); return n; },
  get: async (k: string) => { up(); return store.get(k) ?? null; },
  set: async (k: string, v: string) => { up(); store.set(k, v); },
  setNx: async (k: string, v: string) => { up(); return store.has(k) ? false : (store.set(k, v), true); },
  del: async (k: string) => { up(); store.delete(k); },
};
vi.mock("@/lib/stores/redis", () => ({ redisConfigured: () => true, kv }));
const { paceOf, saysProgram, PAGES_PER_WINDOW } = await import("@/lib/visitor");
const { ration, visitorHash, within } = await import("@/lib/rate");

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";
const from = (ip: string, ua = CHROME) => new Headers({ "x-forwarded-for": ip, "user-agent": ua });
beforeEach(() => { store.clear(); redisUp = true; });

describe("who is opening the page (lib/visitor.ts)", () => {
  it("a person gets live prices; past 40 pages in ten minutes, that connection gets the saved copy and others don't", async () => {
    for (let i = 0; i < PAGES_PER_WINDOW; i++) expect(await paceOf(from("203.0.113.5"))).toBe("live");
    expect(await paceOf(from("203.0.113.5"))).toBe("saved");
    expect(await paceOf(from("203.0.113.6"))).toBe("live");
  });

  it("a client that says it is a program gets the saved copy from the first page", async () => {
    for (const ua of ["rize-catches", "curl/8.4.0", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "", "python-requests/2.31 something long"]) expect(await paceOf(from("203.0.113.7", ua))).toBe("saved");
    for (const ua of [CHROME, "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1", "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0"]) expect(saysProgram(ua)).toBe(false);
  });

  it("never keeps an address, and reads one IPv6 block as one visitor", async () => {
    await paceOf(from("203.0.113.5"));
    expect([...store.keys()].join()).not.toContain("203.0.113.5");
    expect(visitorHash("2001:db8:1:2:aaaa::1")).toBe(visitorHash("2001:db8:1:2:bbbb::2"));
    expect(visitorHash("2001:db8:1:2::1")).not.toBe(visitorHash("2001:db8:1:3::1"));
  });

  it("serves everybody as a person if the count can't be kept", async () => {
    redisUp = false;
    expect(await paceOf(from("203.0.113.5"))).toBe("live");
  });
});

describe("the shared brakes (lib/rate.ts)", () => {
  it("count one visitor, and everybody together", async () => {
    const req = new Request("https://x.test", { headers: from("198.51.100.1") });
    expect([await within(req, "t1", 2), await within(req, "t1", 2), await within(req, "t1", 2)]).toEqual([true, true, false]);
    expect([await ration("r1", 1), await ration("r1", 1)]).toEqual([true, false]);
  });
});

describe("the saved copy (lib/shared-cache.ts)", () => {
  const policy = { fresh: 30, keep: 120, saved: 600 };
  it("serves a repeated visit for ten minutes with what a person would have refreshed", async () => {
    let asked = 0;
    const ask = async () => ++asked;
    await shared(kv, "k", policy, ask, () => 0);
    expect(await shared(kv, "k", policy, ask, () => 500_000, "saved")).toBe(1);
    expect(asked).toBe(1);
    store.delete("k:lock"); // the lock of the first read ran out long ago
    expect(await shared(kv, "k", policy, ask, () => 500_000)).toBe(2);
  });

  it("keeps answering from this server's memory when Redis is down, asking the source once per period", async () => {
    redisUp = false;
    let asked = 0;
    const ask = async () => ++asked;
    await Promise.all([1, 2, 3].map(() => shared(kv, "m", policy, ask, () => 0)));
    expect(await shared(kv, "m", policy, ask, () => 20_000)).toBe(1);
    expect(asked).toBe(1);
  });

  it("a read a cron already did is a read visits don't have to do", async () => {
    await putShared(kv, "p", policy, "cron", () => 0);
    expect(await shared(kv, "p", policy, async () => "visit", () => 1000)).toBe("cron");
  });

  it("an ask that ran out of its ration doesn't cost the last good value", async () => {
    await putShared(kv, "q", policy, "old", () => 0);
    expect(await shared(kv, "q", policy, async () => { throw new NotNow("ration"); }, () => 60_000)).toBe("old");
  });
});

describe("the pause when a source refuses (lib/breaker.ts)", () => {
  it("stops everyone, then lets one caller try again, and opens when it answers", async () => {
    const [a, b] = [breaker(kv, "x"), breaker(kv, "x")]; // two server instances
    expect(await a.may()).toBe(true);
    await a.refused();
    expect([await a.may(), await b.may()]).toEqual([false, false]);
    store.delete("tadashi:pause:x"); // ten minutes later
    const [c, d] = [breaker(kv, "x"), breaker(kv, "x")];
    expect([await c.may(), await d.may()]).toEqual([true, false]);
    await c.answered();
    expect(await breaker(kv, "x").may()).toBe(true);
  });
});
