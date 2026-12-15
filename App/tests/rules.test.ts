import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/stores/redis", () => ({ kv: { incr: async () => 1, get: async () => null } }));

const { buyBlocked, countryOf } = await import("@/lib/geo");
const { tadashiFee } = await import("@/lib/fees");
const { isSolanaAddress } = await import("@/lib/holdings");
const { parseIntent, guessLang } = await import("@/lib/intent");
const { SOLANA_STOCKS } = await import("@/lib/registry/solana-versions");

afterEach(() => vi.unstubAllEnvs());

describe("where buying is allowed (lib/geo.ts)", () => {
  it("reads the country from the edge header", () => {
    expect(countryOf(new Headers({ "x-vercel-ip-country": "mx" }))).toBe("MX");
    expect(countryOf(new Headers())).toBeNull();
    expect(countryOf(new Headers({ "x-vercel-ip-country": "<script>" }))).toBeNull();
  });

  it("blocks the US, the UK, Canada and Australia, and lets the rest buy", () => {
    for (const c of ["US", "GB", "CA", "AU"]) expect(buyBlocked(c)).toBe(true);
    for (const c of ["MX", "AR", "CO", "ES", "BR"]) expect(buyBlocked(c)).toBe(false);
  });

  it("on the deployed site, an unknown country is blocked", () => {
    vi.stubEnv("VERCEL", "1");
    expect(buyBlocked(null)).toBe(true);
    vi.stubEnv("VERCEL", "");
    expect(buyBlocked(null)).toBe(false);
  });
});

describe("the buy fee (lib/fees.ts)", () => {
  it("is off without a valid referral account", () => {
    vi.stubEnv("TADASHI_REFERRAL_ACCOUNT", "");
    expect(tadashiFee()).toBeNull();
    vi.stubEnv("TADASHI_REFERRAL_ACCOUNT", "not-an-address");
    expect(tadashiFee()).toBeNull();
  });

  it("defaults to 0.5% and stays inside Jupiter's 0.5% to 2.55% range", () => {
    vi.stubEnv("TADASHI_REFERRAL_ACCOUNT", "48afYD1Y6T8j2ZJQsfxTEyucqUWATZqcCPUMh1JvYdf8");
    vi.stubEnv("TADASHI_FEE_BPS", "");
    expect(tadashiFee()?.bps).toBe(50);
    vi.stubEnv("TADASHI_FEE_BPS", "10");
    expect(tadashiFee()?.bps).toBe(50);
    vi.stubEnv("TADASHI_FEE_BPS", "9999");
    expect(tadashiFee()?.bps).toBe(255);
    vi.stubEnv("TADASHI_FEE_BPS", "abc");
    expect(tadashiFee()?.bps).toBe(50);
  });
});

describe("inputs", () => {
  it("recognises a Solana address", () => {
    expect(isSolanaAddress("6jZ5cZtcPkCyUea1A9dgtKSLxKTi9rokpEweaufYzADW")).toBe(true);
    expect(isSolanaAddress("0x52908400098527886E0F7030069857D2E4169EE7")).toBe(false);
    expect(isSolanaAddress("")).toBe(false);
  });

  it("understands free-text requests in English and Spanish (used by the X bot)", () => {
    expect(parseIntent("check NVDA $500")).toMatchObject({ ok: true, intent: { ticker: "NVDA", amount: 500, lang: "en" } });
    expect(parseIntent("¿cuánto me cuesta Tesla con 200?")).toMatchObject({ ok: true, intent: { ticker: "TSLA", amount: 200, lang: "es" } });
    expect(parseIntent("nvidia 5k")).toMatchObject({ ok: true, intent: { ticker: "NVDA", amount: 5000 } });
    expect(parseIntent("NVDAx")).toMatchObject({ ok: true, intent: { ticker: "NVDA", amountDefaulted: true } });
    expect(parseIntent("hello there")).toMatchObject({ ok: false });
    expect(guessLang("revisa apple")).toBe("es");
  });

  it("knows a request in Portuguese or Japanese without being told", () => {
    expect(guessLang("quanto custa a Tesla com 100 dólares?")).toBe("pt");
    expect(guessLang("verifique minha carteira")).toBe("pt");
    expect(guessLang("テスラを500ドルで確認")).toBe("ja");
    expect(guessLang("check TSLA $50")).toBe("en");
    expect(parseIntent("quanto custa Apple com 200?")).toMatchObject({ ok: true, intent: { ticker: "AAPL", amount: 200, lang: "pt" } });
    expect(parseIntent("テスラを500ドルで確認")).toMatchObject({ ok: true, intent: { ticker: "TSLA", amount: 500, lang: "ja" } });
  });

  it("answers in Portuguese when the caller asks for it", () => {
    expect(parseIntent("check NVDA $500", "pt")).toMatchObject({ ok: true, intent: { ticker: "NVDA", amount: 500, lang: "pt" } });
    expect(parseIntent("check FOO", "pt")).toMatchObject({ ok: false, error: "unknown-stock", hint: "Não conheço FOO. Tente NVDA, TSLA ou AAPL." });
    expect(parseIntent("hello there", "pt")).toMatchObject({ ok: false, error: "no-stock", hint: 'Diga o nome de uma ação, por exemplo "check NVDA $500".' });
  });

  it("answers in Japanese when the caller asks for it", () => {
    expect(parseIntent("check NVDA $500", "ja")).toMatchObject({ ok: true, intent: { ticker: "NVDA", amount: 500, lang: "ja" } });
    expect(parseIntent("check FOO", "ja")).toMatchObject({ ok: false, error: "unknown-stock", hint: "FOOにはまだ対応していません。NVDA、TSLA、AAPLなどをお試しください。" });
    expect(parseIntent("hello there", "ja")).toMatchObject({ ok: false, error: "no-stock", hint: "銘柄名を入れてください。例：「check NVDA $500」" });
  });
});

describe("the registry of tracked tokens", () => {
  it("has 10 stocks and 36 tokens, each with a valid and unique Solana mint", () => {
    const mints = SOLANA_STOCKS.flatMap((s) => s.versions.map((v) => v.mint));
    expect(SOLANA_STOCKS).toHaveLength(10);
    expect(mints).toHaveLength(36);
    expect(new Set(mints).size).toBe(36);
    for (const m of mints) expect(isSolanaAddress(m)).toBe(true);
    expect(new Set(SOLANA_STOCKS.map((s) => s.ticker)).size).toBe(10);
  });
});
