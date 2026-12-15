import "server-only";
// The summary a partner (the Aun bot) turns into a reply, including a ready short line that fits on X.
import type { CheckData } from "@/lib/check";
import { LOCALE, usd, type Lang } from "@/lib/i18n";
import { buyFact, issuerFact, pick, priceFact, shortIssuer, summaryState, verdictText, xLength } from "@/lib/summary";

/** Measured the way X counts (lib/summary.ts xLength): a Japanese character weighs 2. */
const MAX_LINE = 180;

export interface ReceiptSummary {
  id: string;
  root: string;
  url: string;
  lang: Lang;
  ticker: string;
  amountUsd: number;
  market: "open" | "closed";
  estClose: { priceUsd: number; closeAt: string; weekday: string } | null;
  best: { symbol: string; issuer: string; sharesForAmount: number | null; costPerShareUsd: number; gapVsEstClosePct: number | null } | null;
  ties: { symbol: string; issuer: string; extraUsdForAmount: number }[];
  blocked: { symbol: string; issuer: string; reason: string }[];
  anchored: boolean;
  /** The check's answer in plain words: the sentence and the three facts shown on the page. */
  answer: { verdict: string; canBuy: string; issuerCan: string | null; price: string | null };
  shortLine: string;
  shortLineLevel: number;
  shortLineAlt: string;
}

/** "$5,000" in English, Spanish and Japanese (as they always were); "$ 5.000" in Portuguese, the way priceFact writes it. */
const amountText = (lang: Lang, n: number) => (lang === "pt" ? usd(lang, n, 0) : "$" + n.toLocaleString("en-US"));

function weekday(iso: string, lang: Lang) {
  return new Intl.DateTimeFormat(LOCALE[lang], { timeZone: "America/New_York", weekday: "short" }).format(new Date(iso)).replace(".", "");
}

/**
 * Five levels, longest first; each drops one thing. Level 5 always fits.
 * The line is the check's answer (lib/summary.ts): how many tokens a normal wallet can buy and what the issuer can do.
 * It never names a token to buy.
 */
function lines(c: CheckData, lang: Lang): string[] {
  const s = c.summary;
  const verdict = verdictText(lang, s);
  if (summaryState(s) !== "ok") return [verdict, verdict, verdict, verdict, verdict];
  const first = lang === "ja" ? `${verdict.split("。")[0]}。` : verdict.split(". ")[0].replace(/\.?$/, ".");
  const approval = s.tokens.find((t) => t.why === "approval");
  const blocked = approval
    ? pick(lang,
      ` The one from ${shortIssuer(approval.issuer)} can't be bought with a normal wallet.`,
      ` El de ${shortIssuer(approval.issuer)} no se puede comprar con una wallet normal.`,
      ` O da ${shortIssuer(approval.issuer)} não pode ser comprado com uma carteira comum.`,
      `${shortIssuer(approval.issuer)}のトークンは通常のウォレットでは購入できません。`)
    : "";
  const g = s.best?.gapPct;
  const amt = amountText(lang, c.amountUsd);
  const price =
    g != null && Math.abs(g) >= 0.05
      ? pick(lang,
        ` For ${amt} you pay ${Math.abs(g).toFixed(1)}% ${g > 0 ? "over" : "under"} the estimated close.`,
        ` Con ${amt} pagas ${Math.abs(g).toFixed(1)}% ${g > 0 ? "sobre" : "bajo"} el cierre estimado.`,
        ` Com ${amt} você paga ${Math.abs(g).toFixed(1).replace(".", ",")}% ${g > 0 ? "acima" : "abaixo"} do fechamento estimado.`,
        `${amt}の場合、推定終値より${Math.abs(g).toFixed(1)}%${g > 0 ? "高い" : "低い"}価格です。`)
      : "";
  const n = s.tokens.filter((t) => t.buyable).length;
  const m = s.tokens.length;
  const tiny = pick(lang,
    `${c.stock.ticker} on Solana: ${n} of ${m} token${m === 1 ? "" : "s"} can be bought with a normal wallet.`,
    `${c.stock.ticker} en Solana: ${n} de ${m} ${m === 1 ? "token se puede" : "tokens se pueden"} comprar con una wallet normal.`,
    `${c.stock.ticker} na Solana: ${n} de ${m} ${m === 1 ? "token pode ser comprado" : "tokens podem ser comprados"} com uma carteira comum.`,
    `Solana上の${c.stock.ticker}：トークン${m}種類のうち${n}種類は、通常のウォレットで購入できます。`);
  return [`${verdict}${blocked}${price}`, `${verdict}${blocked}`, verdict, first, tiny];
}

export function buildSummary(c: CheckData, r: { id: string; root: string; anchored: boolean }, lang: Lang, source?: string): ReceiptSummary {
  const wd = c.reference ? weekday(c.reference.closeAt, lang) : null;
  const all = lines(c, lang);
  let level = all.findIndex((l) => xLength(l) <= MAX_LINE);
  if (level < 0) level = 4;
  const best = c.best;
  return {
    id: r.id,
    root: r.root,
    url: `https://www.tadashi.app/${lang}/r/${r.id}${source ? `?s=${source}` : ""}`,
    lang,
    ticker: c.stock.ticker,
    amountUsd: c.amountUsd,
    market: c.market,
    estClose: c.reference && wd ? { priceUsd: c.reference.priceUsd, closeAt: c.reference.closeAt, weekday: wd } : null,
    best:
      best && best.quote.costPerShareUsd
        ? { symbol: best.symbol, issuer: best.issuer, sharesForAmount: best.quote.shares, costPerShareUsd: best.quote.costPerShareUsd, gapVsEstClosePct: c.market === "closed" ? best.costGapPct : null }
        : null,
    ties: c.ties.map((t) => ({ symbol: t.row.symbol, issuer: t.row.issuer, extraUsdForAmount: t.extraUsd })),
    blocked: c.rows
      .filter((x) => !x.quote.available)
      .map((x) => ({ symbol: x.symbol, issuer: x.issuer, reason: x.blocked ?? x.quote.reason ?? "no-route" })),
    anchored: r.anchored,
    answer: { verdict: verdictText(lang, c.summary), canBuy: buyFact(lang, c.summary), issuerCan: issuerFact(lang, c.summary), price: priceFact(lang, c.summary) },
    shortLine: all[level],
    shortLineLevel: level + 1,
    shortLineAlt: all[Math.min(4, level + 1)],
  };
}
