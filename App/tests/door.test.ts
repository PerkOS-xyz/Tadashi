import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDoor, secondsToTomorrow, visitorKind } from "@/lib/access/door";
import { ownHeaders, ownPagesOnly } from "@/lib/access/own-pages";
import { newPass, readPass } from "@/lib/access/pass";

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (real) => ({ ...(await real<typeof import("next/server")>()), connection: async () => {} }));
const store = new Map<string, number>();
vi.mock("@/lib/stores/redis", () => ({ redisConfigured: () => true, usageStore: { add: async () => [] }, kv: { incr: async (k: string) => { const n = (store.get(k) ?? 0) + 1; store.set(k, n); return n; } } }));
const TERMS = { scheme: "exact", network: "solana:x", amount: "10000", asset: "usdc", payTo: "treasury", maxTimeoutSeconds: 60, extra: { feePayer: "f" } };
let selling = true;
vi.mock("@/lib/x402/pay-per-call", async () => {
  const { encode } = await import("@/lib/x402/protocol");
  return { terms: async () => (selling ? TERMS : null), challenge: (_r: Request, r: object, message: string) => Response.json({ error: { code: "payment-required", message }, accepts: [r] }, { status: 402, headers: { "PAYMENT-REQUIRED": encode({ accepts: [r] }) } }) };
});
const { pageDoor, personPage } = await import("@/lib/door");
const { callParams, counted } = await import("@/lib/free-pages");
const { proxy } = await import("@/proxy");
const { NextRequest } = await import("next/server");

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";
const GOOGLE = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const ready = () => { const w: Promise<unknown>[] = []; return { later: (p: Promise<unknown>) => { w.push(p); }, done: () => Promise.all(w) }; };
let octet = 0;
beforeEach(() => { store.clear(); selling = true; octet++; });
const visit = (path: string, o: { ua?: string; headers?: Record<string, string> } = {}) => new NextRequest(`https://www.tadashi.app${path}`, { headers: { "x-forwarded-for": `203.0.113.${octet}`, "user-agent": o.ua ?? CHROME, accept: "text/html", ...o.headers } });
const read = async (path: string, o: Parameters<typeof visit>[1] & { times?: number } = {}) => { let r = null; for (let i = 0; i < (o.times ?? 1); i++) { const w = ready(); r = await pageDoor(visit(path, o), w.later); await w.done(); } return r; };

describe("who a visitor says it is", () => {
  it("tells search engines and assistants from other programs, and both from browsers", () => {
    for (const ua of [GOOGLE, "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.3; +https://openai.com/searchbot", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)", "facebookexternalhit/1.1", "WhatsApp/2.23.20.0", "Twitterbot/1.0"]) expect(visitorKind(ua), ua).toBe("search");
    for (const ua of ["rize-catches", "node", "curl/8.7.1", "", null, "Mozilla/5.0 (compatible; sitewatch/1.0; contract-address monitor)", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)"]) expect(visitorKind(ua), String(ua)).toBe("program");
    for (const ua of [CHROME, "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1"]) expect(visitorKind(ua), ua).toBe("person");
  });
});

describe("the day's free pages (lib/access/door.ts)", () => {
  const make = (over: object = {}) => { const n = new Map<string, number>(); const at = { now: new Date("2026-12-16T12:00:00Z") }; return { n, at, door: createDoor({ count: async (k) => { n.set(k, (n.get(k) ?? 0) + 1); return n.get(k)!; }, hash: (s) => `h(${s.length})`, limits: () => ({ program: 2, person: 3, address: 5, search: 4 }), now: () => at.now, ...over }) }; };
  const ask = async (d: ReturnType<typeof make>["door"], v: { address?: string; userAgent?: string; pass?: string } = {}) => { const w = ready(); const r = await d.ask({ address: "1.1.1.1", userAgent: CHROME, ...v }, w.later); await w.done(); return r.over; };

  it("stops a program after its pages, and starts again the next day: nobody is out for good", async () => {
    const { door, at } = make();
    expect([await ask(door, { userAgent: "node" }), await ask(door, { userAgent: "node" }), await ask(door, { userAgent: "node" })]).toEqual([false, false, true]);
    at.now = new Date("2026-12-17T00:00:01Z");
    expect(await ask(door, { userAgent: "node" })).toBe(false);
  });

  it("never makes a person wait for the count, and gives each browser on a connection its own pages", async () => {
    const { door } = make();
    const never = createDoor({ count: () => new Promise(() => {}), hash: String, limits: () => ({ program: 1, person: 1, address: 1, search: 1 }) });
    expect((await never.ask({ address: "a", userAgent: CHROME }, () => {})).over).toBe(false);
    for (let i = 0; i < 4; i++) expect(await ask(door)).toBe(false); // the fourth finds out, the fifth is told
    expect(await ask(door)).toBe(true);
    expect(await ask(door, { userAgent: `${CHROME} Edg/128` })).toBe(false);
  });

  it("stops a program that changes its name on every page, by its connection", async () => {
    const { door } = make({ hash: String });
    const out: boolean[] = [];
    for (let i = 0; i < 8; i++) out.push(await ask(door, { userAgent: `${CHROME} v${i}` }));
    expect(out).toEqual([false, false, false, false, false, false, true, true]);
  });

  it("counts a pass on its own", async () => {
    const { door } = make();
    for (let i = 0; i < 5; i++) await ask(door);
    expect([await ask(door), await ask(door, { pass: "p1" })]).toEqual([true, false]);
  });

  it("serves the page when the count can't be kept", async () => {
    const { door } = make({ count: async () => { throw new Error("redis down"); } });
    for (let i = 0; i < 9; i++) expect(await ask(door, { userAgent: "node" })).toBe(false);
  });

  it("knows how long is left until midnight UTC", () => {
    expect(secondsToTomorrow(new Date("2026-12-16T23:59:00Z"))).toBe(60);
  });
});

describe("a person's pass (lib/access/pass.ts)", () => {
  it("is good for a day, only if the server signed it", () => {
    const now = Date.parse("2026-12-16T12:00:00Z");
    const p = newPass("s", now);
    expect(readPass("s", p, now)).toBe(p.split(".")[0]);
    expect(readPass("s", p, now + 86_401_000)).toBeNull();
    expect(readPass("other", p, now)).toBeNull();
    expect(readPass("s", p.replace(/^./, (c) => (c === "a" ? "b" : "a")), now)).toBeNull();
    for (const bad of [null, "", "a.b", "a.b.c"]) expect(readPass("s", bad, now)).toBeNull();
  });
});

describe("Tadashi's pages (lib/door.ts)", () => {
  it("counts the ones with data, and never the documentation", () => {
    const q = new URLSearchParams("amount=250");
    expect(counted("/es/s/nvda", q)).toEqual({ what: "stock", api: "/api/v1/check?ticker=NVDA&amount=250&lang=es" });
    expect(counted("/en", q)?.api).toBe("/api/v1/tokens");
    expect(counted("/en/app", q)?.what).toBe("app");
    expect(counted("/en/r/a25a4a83ec70", q)).toEqual({ what: "receipt", api: null });
    for (const p of ["/en/developers", "/en/how", "/en/terms", "/en/contact", "/en/agents", "/en/s/NVDA/opengraph-image", "/fr", "/"]) expect(counted(p, q), p).toBeNull();
  });

  it("tells a program the price after its 100 pages, at the page's own address", async () => {
    expect(await read("/en/s/NVDA", { ua: "node", times: 100 })).toBeNull();
    const r = (await read("/en/s/NVDA", { ua: "node" }))!;
    expect(r.status).toBe(402);
    expect(r.headers.get("PAYMENT-REQUIRED")).toBeTruthy();
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await r.json()).error.message).toContain("/api/v1/check?ticker=NVDA");
    expect(await read("/en/developers", { ua: "node" })).toBeNull();
  });

  it("gives a program that pays, or has a key, the API's answer", async () => {
    const paid = (await read("/en/s/NVDA?amount=50", { ua: "node", headers: { "PAYMENT-SIGNATURE": "x" } }))!;
    expect(paid.headers.get("x-middleware-rewrite")).toBe("https://www.tadashi.app/api/v1/check?ticker=NVDA&amount=50&lang=en");
    const key = { authorization: `Bearer tds_${"a".repeat(40)}` };
    expect(await read("/en", { ua: "node", headers: key, times: 100 })).toBeNull();
    expect((await read("/en", { ua: "node", headers: key }))!.headers.get("x-middleware-rewrite")).toBe("https://www.tadashi.app/api/v1/tokens");
  });

  it("answers a paid page about that page's stock, whichever address the API sees", () => {
    const ask = (u: string) => Object.fromEntries(callParams(new Request(`https://www.tadashi.app${u}`)));
    expect(ask("/es/s/TSLA?amount=50")).toEqual({ ticker: "TSLA", amount: "50", lang: "es" });
    expect(ask("/api/v1/check?ticker=TSLA&amount=50&lang=es")).toEqual({ ticker: "TSLA", amount: "50", lang: "es" });
    expect(ask("/en?ticker=TSLA")).toEqual({});
  });

  it("has nothing to sell for a receipt, or with x402 off: come back tomorrow", async () => {
    await read("/en", { ua: "node", times: 101 });
    expect((await read("/en/r/a25a4a83ec70", { ua: "node" }))!.status).toBe(429);
    selling = false;
    expect((await read("/en", { ua: "node" }))!.status).toBe(429);
  });

  it("asks a search engine to slow down, never to pay", async () => {
    expect(await read("/en", { ua: GOOGLE, times: 2000 })).toBeNull();
    expect((await read("/en", { ua: GOOGLE }))!.status).toBe(429);
  });

  it("gives a person one button, in their language, and a pass opens the door", async () => {
    process.env.CRON_SECRET = "test-secret";
    expect(await read("/es/s/NVDA", { times: 300 })).toBeNull();
    await read("/es/s/NVDA");
    const r = (await read("/es/s/NVDA"))!;
    expect(r.headers.get("content-type")).toContain("text/html");
    const html = await r.text();
    expect(html).toContain('action="/api/pass"');
    expect(html).toContain("Continuar");
    expect(html).toContain('value="/es/s/NVDA"');
    expect(await read("/es/s/NVDA", { headers: { cookie: `tadashi_pass=${newPass("test-secret")}` } })).toBeNull();
  });

  it("gives a pass only to Tadashi's own button, and goes back only to one of its pages", async () => {
    process.env.CRON_SECRET = "test-secret";
    const { GET } = await import("@/app/api/pass/route");
    const press = (to: string, h: Record<string, string> = { "sec-fetch-site": "same-origin" }) => GET(new Request(`https://www.tadashi.app/api/pass?to=${encodeURIComponent(to)}`, { headers: { host: "www.tadashi.app", "x-forwarded-for": `198.51.100.${octet}`, ...h } }));
    const good = await press("/es/s/NVDA?amount=50");
    expect([good.status, good.headers.get("location")]).toEqual([303, "/es/s/NVDA?amount=50"]);
    expect(readPass("test-secret", /tadashi_pass=([^;]+)/.exec(good.headers.get("set-cookie") ?? "")?.[1])).toBeTruthy();
    for (const to of ["https://evil.example", "//evil.example", "/en//evil.example", "/api/market", "/en\\evil", ""]) expect((await press(to)).headers.get("location"), to).toBe("/");
    for (const h of [{}, { "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "none" }, { referer: "https://evil.example/" }] as Record<string, string>[]) {
      const r = await press("/en", h);
      expect([r.status, r.headers.get("set-cookie")]).toEqual([403, null]);
    }
  });

  it("writes the address back into the page as text, never as markup", () => {
    expect(personPage("en", '/en?x="><script>')).not.toContain("<script>");
  });

  it("sends the Markdown route to the page, and only to a page of this site", async () => {
    const go = async (p: string) => (await proxy(visit(p), { waitUntil: () => {} } as never))!.headers.get("location");
    expect(await go("/api/md/en/s/NVDA?amount=5")).toBe("https://www.tadashi.app/en/s/NVDA?amount=5");
    expect(new URL((await go("/api/md//evil.example/x"))!).host).toBe("www.tadashi.app");
  });
});

describe("the data behind the pages (lib/access/own-pages.ts)", () => {
  const req = (h: Record<string, string>) => new Request("https://www.tadashi.app/api/market", { headers: { host: "www.tadashi.app", ...h } });
  it("answers Tadashi's pages and sends everyone else to the API", async () => {
    expect(ownPagesOnly(req({ "sec-fetch-site": "same-origin" }), "/api/v1/tokens")).toBeNull();
    expect(ownPagesOnly(req({ referer: "https://www.tadashi.app/en/app" }), "/api/v1/tokens")).toBeNull();
    for (const h of [{}, { "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "none" }, { referer: "https://other.example/" }] as Record<string, string>[]) {
      const r = ownPagesOnly(req(h), "/api/v1/tokens")!;
      expect([r.status, r.headers.get("location"), r.headers.get("cache-control")]).toEqual([307, "/api/v1/tokens", "no-store"]);
    }
    expect(ownPagesOnly(req({}), null)!.status).toBe(403);
  });
  it("lets the shared cache keep only what is told apart by that header", () => {
    expect(ownHeaders(req({ "sec-fetch-site": "same-origin" }), "public, s-maxage=15")).toEqual({ "cache-control": "public, s-maxage=15", vary: "Sec-Fetch-Site" });
    expect(ownHeaders(req({ referer: "https://www.tadashi.app/" }), "public, s-maxage=15")["cache-control"]).toBe("private, no-store");
  });
});
