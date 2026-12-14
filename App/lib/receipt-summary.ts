import "server-only";
// The summary a partner (the Aun bot) turns into a reply, including a ready short line that fits on X.
import type { CheckData } from "@/lib/check";
import { buyFact, issuerFact, priceFact, shortIssuer, summaryState, verdictText } from "@/lib/summary";

const MAX_LINE = 180;

export interface ReceiptSummary {
  id: string;
  root: string;
  url: string;
  lang: "en" | "es";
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

const amountText = (n: number) => "$" + n.toLocaleString("en-US");

function weekday(iso: string, lang: "en" | "es") {
  return new Intl.DateTimeFormat(lang === "es" ? "es-MX" : "en-US", { timeZone: "America/New_York", weekday: "short" }).format(new Date(iso)).replace(".", "");
}

/**
 * Five levels, longest first; each drops one thing. Level 5 always fits.
 * The line is the check's answer (lib/summary.ts): how many tokens a normal wallet can buy and what the issuer can do.
 * It never names a token to buy.
 */
function lines(c: CheckData, lang: "en" | "es"): string[] {
  const es = lang === "es";
  const s = c.summary;
  const verdict = verdictText(lang, s);
  if (summaryState(s) !== "ok") return [verdict, verdict, verdict, verdict, verdict];
  const first = verdict.split(". ")[0].replace(/\.?$/, ".");
  const approval = s.tokens.find((t) => t.why === "approval");
  const blocked = approval
    ? es ? ` El de ${shortIssuer(approval.issuer)} no se puede comprar con una wallet normal.` : ` The one from ${shortIssuer(approval.issuer)} can't be bought with a normal wallet.`
    : "";
  const g = s.best?.gapPct;
  const amt = amountText(c.amountUsd);
  const price =
    g != null && Math.abs(g) >= 0.05
      ? es ? ` Con ${amt} pagas ${Math.abs(g).toFixed(1)}% ${g > 0 ? "sobre" : "bajo"} el cierre estimado.` : ` For ${amt} you pay ${Math.abs(g).toFixed(1)}% ${g > 0 ? "over" : "under"} the estimated close.`
      : "";
  const n = s.tokens.filter((t) => t.buyable).length;
  const m = s.tokens.length;
  const tiny = es
    ? `${c.stock.ticker} en Solana: ${n} de ${m} ${m === 1 ? "token se puede" : "tokens se pueden"} comprar con una wallet normal.`
    : `${c.stock.ticker} on Solana: ${n} of ${m} token${m === 1 ? "" : "s"} can be bought with a normal wallet.`;
  return [`${verdict}${blocked}${price}`, `${verdict}${blocked}`, verdict, first, tiny];
}

export function buildSummary(c: CheckData, r: { id: string; root: string; anchored: boolean }, lang: "en" | "es", source?: string): ReceiptSummary {
  const wd = c.reference ? weekday(c.reference.closeAt, lang) : null;
  const all = lines(c, lang);
  let level = all.findIndex((l) => l.length <= MAX_LINE);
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
