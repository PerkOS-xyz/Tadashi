import { describe, expect, it } from "vitest";
import type { CheckData } from "@/lib/check";
import { buildSummary } from "@/lib/receipt-summary";
import { xLength, type Summary, type SummaryToken } from "@/lib/summary";

// The line a partner (the bot on X) posts: the check's answer, never a token to buy.
const tok = (issuer: string, symbol: string, o: Partial<SummaryToken> = {}): SummaryToken => ({
  issuer, symbol, buyable: true, why: null, powers: { freeze: true, move: true, pause: true }, ...o,
});
const nvda: Summary = {
  ticker: "NVDA", name: "Nvidia", amountUsd: 500, closed: true,
  tokens: [
    tok("xStocks", "NVDAx"),
    tok("Ondo Finance", "NVDAon", { powers: { freeze: true, move: false, pause: true } }),
    tok("Backpack Securities", "NVDA"),
    tok("Securitize", "NVDA", { buyable: false, why: "approval" }),
  ],
  best: { issuer: "Ondo Finance", symbol: "NVDAon", costPerShareUsd: 128.41, gapPct: 0.4 },
  spreadUsd: 0.09,
};
const check = (summary: Summary): CheckData =>
  ({ stock: { ticker: summary.ticker, name: summary.name }, amountUsd: summary.amountUsd, market: "closed", reference: null, best: null, ties: [], rows: [], summary }) as unknown as CheckData;
const seal = { id: "a25a4a83ec70", root: "a25a4a83ec70aea0", anchored: true };

describe("the line a partner posts (lib/receipt-summary.ts)", () => {
  it("is the check's answer and fits in 180 characters", () => {
    const es = buildSummary(check(nvda), seal, "es", "x");
    expect(es.shortLine).toBe("Puedes comprar 3 de los 4 tokens de Nvidia con una wallet normal. En 2 de ellos, el emisor puede sacarlos de tu wallet. El de Securitize no se puede comprar con una wallet normal.");
    expect(es.shortLine.length).toBeLessThanOrEqual(180);
    expect(es.url).toBe("https://www.tadashi.app/es/r/a25a4a83ec70?s=x");
    const en = buildSummary(check(nvda), seal, "en");
    expect(en.shortLine).toBe("You can buy 3 of the 4 Nvidia tokens with a normal wallet. On 2 of them, the issuer can move the tokens out of your wallet.");
    expect(en.shortLine.length).toBeLessThanOrEqual(180);
    const pt = buildSummary(check(nvda), seal, "pt", "x");
    expect(pt.shortLine).toBe("Você pode comprar 3 dos 4 tokens de Nvidia com uma carteira comum. Em 2 deles, o emissor pode tirá-los da sua carteira.");
    expect(pt.shortLine.length).toBeLessThanOrEqual(180);
    expect(pt.url).toBe("https://www.tadashi.app/pt/r/a25a4a83ec70?s=x");
    // Japanese is measured the way X counts it (each Japanese character weighs 2), so it keeps fewer parts.
    const ja = buildSummary(check(nvda), seal, "ja", "x");
    expect(ja.shortLine).toBe("Nvidiaのトークン4種類のうち3種類は、通常のウォレットで購入できます。そのうち2種類は、発行体がトークンをウォレットから移動できます。");
    expect(xLength(ja.shortLine)).toBeLessThanOrEqual(180);
    expect(ja.shortLineAlt).toBe("Nvidiaのトークン4種類のうち3種類は、通常のウォレットで購入できます。");
    expect(ja.url).toBe("https://www.tadashi.app/ja/r/a25a4a83ec70?s=x");
    expect(ja.answer.price).toContain("推定終値");
    expect(ja.answer.price).toContain("手数料込み");
  });

  it("adds the price fact when there is room", () => {
    const tsla: Summary = { ...nvda, ticker: "TSLA", name: "Tesla", tokens: nvda.tokens.slice(0, 3) };
    expect(buildSummary(check(tsla), seal, "es").shortLine).toBe("Puedes comprar los 3 tokens de Tesla con una wallet normal. En 2 de ellos, el emisor puede sacarlos de tu wallet. Con $500 pagas 0.4% sobre el cierre estimado.");
    expect(buildSummary(check(tsla), seal, "pt").shortLine).toBe("Você pode comprar os 3 tokens de Tesla com uma carteira comum. Em 2 deles, o emissor pode tirá-los da sua carteira. Com $\u00a0500 você paga 0,4% acima do fechamento estimado.");
  });

  it("never says which token to buy or which is cheapest", () => {
    for (const lang of ["en", "es", "pt", "ja"] as const) {
      const s = buildSummary(check(nvda), seal, lang);
      const text = [s.shortLine, s.shortLineAlt, s.answer.verdict].join(" ");
      expect(text).not.toMatch(/lowest total|cheapest|menor costo|más barat|best|mejor|recommend|recomend|おすすめ|推奨|最良|ベスト|最安/i);
    }
  });

  it("carries the sentence and the three facts for partners that want more than one line", () => {
    const s = buildSummary(check(nvda), seal, "es");
    expect(s.answer.verdict).toContain("Puedes comprar 3 de los 4");
    expect(s.answer.canBuy).toContain("Securitize");
    expect(s.answer.issuerCan).toContain("congelar");
    expect(s.answer.price).toContain("cierre estimado");
  });

  it("says so when no quote arrived, instead of inventing an answer", () => {
    const down: Summary = { ...nvda, tokens: nvda.tokens.map((t) => ({ ...t, buyable: false, why: "error" as const })), best: null, spreadUsd: null };
    expect(buildSummary(check(down), seal, "es").shortLine).toBe("No pudimos cotizar NVDA ahora: Jupiter no respondió a tiempo. Eso no dice nada del token.");
  });
});
