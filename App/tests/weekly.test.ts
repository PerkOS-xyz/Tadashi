import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/stores/redis", () => ({ kv: {} }));
import { parseFollowed, toggleFollow } from "@/lib/follow";
import { LANGS } from "@/lib/i18n";
import type { MintChange } from "@/lib/mint-watch";
import { alertText } from "@/lib/telegram";
import { composeWeekly, MAX_LINES, weeklyText } from "@/lib/weekly";

const change = (over: Partial<MintChange> = {}): MintChange => ({ at: "2026-12-14T10:23:00.000Z", mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", ticker: "NVDA", symbol: "NVDAx", issuer: "xStocks", field: "paused", from: false, to: true, ...over });
const base = { from: new Date("2026-12-08T12:00:00Z"), to: new Date("2026-12-15T12:00:00Z"), changes: [] as MintChange[], wallet: null, followed: [] };
const tesla = { ticker: "TSLA", name: "Tesla", total: 4, approvalOnly: 1, paused: 0, unread: 0 };

describe("following stocks (lib/follow.ts)", () => {
  it("keeps known tickers only, once each, at most three", () => {
    expect(parseFollowed('["nvda","NVDA","tsla","ZZZZ","aapl","spy"]')).toEqual(["NVDA", "TSLA", "AAPL"]);
    expect(parseFollowed("not json")).toEqual([]);
    expect(parseFollowed(null)).toEqual([]);
  });
  it("follows, unfollows and refuses a fourth", () => {
    expect(toggleFollow(["NVDA"], "tsla")).toEqual({ list: ["NVDA", "TSLA"], full: false });
    expect(toggleFollow(["NVDA", "TSLA"], "NVDA")).toEqual({ list: ["TSLA"], full: false });
    expect(toggleFollow(["NVDA", "TSLA", "AAPL"], "SPY")).toEqual({ list: ["NVDA", "TSLA", "AAPL"], full: true });
  });
});

describe("the weekly summary (lib/weekly.ts)", () => {
  it("says when nothing changed, then the wallet and each followed stock", () => {
    const w = composeWeekly({ ...base, lang: "en", wallet: { count: 3, movable: 2, unread: 0 }, followed: [tesla] });
    expect(w.title).toBe("Your week on Tadashi (Dec 8 – Dec 15)");
    expect(w.lines).toEqual([
      "No issuer changed the rules of your tokens this week.",
      "Your wallet: 3 stock tokens. On 2 of them the issuer can move the tokens out of your wallet.",
      "Tesla: 3 of 4 tokens have no block for a normal wallet; 1 only for approved wallets.",
    ]);
  });

  it("puts the issuers' changes first, and never more than five lines", () => {
    const many = Array.from({ length: 4 }, (_, i) => change({ at: `2026-12-1${i}T00:00:00.000Z` }));
    const w = composeWeekly({ ...base, lang: "es", changes: many, wallet: { count: 1, movable: 1, unread: 0 }, followed: [tesla, { ...tesla, ticker: "NVDA", name: "Nvidia" }, { ...tesla, ticker: "AAPL", name: "Apple" }] });
    expect(w.lines[0]).toBe("NVDAx (xStocks): Las transferencias quedaron en pausa.");
    expect(w.lines[2]).toBe("Y 2 cambios más en las reglas: míralos en el panel.");
    expect(w.lines).toHaveLength(MAX_LINES);
  });

  it("never says no powers for a mint Solana didn't answer for", () => {
    const w = composeWeekly({ ...base, lang: "en", wallet: { count: 2, movable: 0, unread: 1 }, followed: [{ ...tesla, unread: 4 }] });
    expect(w.lines[1]).toContain("Solana didn't answer for 1");
    expect(w.lines[2]).toBe("Tesla: Solana didn't answer for its tokens this time.");
  });

  it("is written in every language, with the link and no advice", () => {
    for (const lang of LANGS) {
      const w = composeWeekly({ ...base, lang, changes: [change()], wallet: { count: 2, movable: 1, unread: 0 }, followed: [tesla] });
      const text = weeklyText(w, lang);
      expect(text).toContain(`https://www.tadashi.app/${lang}/app`);
      // The closing line is the "not investment advice" note; the summary itself recommends nothing.
      expect([w.title, ...w.lines].join("\n")).not.toMatch(/recommend|recomend|best|mejor|melhor|おすすめ|推奨|bet\b|apuesta|aposta/i);
    }
    expect(composeWeekly({ ...base, lang: "ja", followed: [tesla] }).lines[1]).toBe("Tesla：4種類のうち3種類は、通常のウォレットでの制限がありません。1種類は承認済みウォレットのみ。");
  });
});

describe("Telegram alerts (lib/telegram.ts)", () => {
  it("only tells a subscriber about the mints they watch", () => {
    expect(alertText({ lang: "en", mints: ["other"] }, [change()])).toBeNull();
    const text = alertText({ lang: "pt", mints: [change().mint] }, [change(), change({ mint: "other" })])!;
    expect(text).toContain("NVDAx (xStocks): as transferências foram pausadas");
    expect(text).toContain("https://www.tadashi.app/pt/app");
    expect(text.match(/•/g)).toHaveLength(1);
  });
});
