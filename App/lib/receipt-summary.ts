import "server-only";
// The summary a partner (the Aun bot) turns into a reply, including a ready short line that fits on X.
import type { CheckData } from "@/lib/check";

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
  shortLine: string;
  shortLineLevel: number;
  shortLineAlt: string;
}

const money = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const amountText = (n: number) => "$" + n.toLocaleString("en-US");
const signed = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`;

function weekday(iso: string, lang: "en" | "es") {
  return new Intl.DateTimeFormat(lang === "es" ? "es-MX" : "en-US", { timeZone: "America/New_York", weekday: "short" }).format(new Date(iso)).replace(".", "");
}

/** Five levels, longest first; each drops one thing. Level 5 always fits. */
function lines(c: CheckData, lang: "en" | "es", wd: string | null): string[] {
  const amt = amountText(c.amountUsd);
  const best = c.best;
  if (!best || !best.quote.costPerShareUsd) {
    const none = lang === "es" ? `Ahora no se puede comprar ninguna versión de ${c.stock.ticker} en Solana con ${amt}.` : `No ${c.stock.ticker} version can be bought on Solana right now for ${amt}.`;
    return [none, none, none, none, none];
  }
  const cost = money(best.quote.costPerShareUsd);
  const gap = c.market === "closed" && best.costGapPct != null && wd ? best.costGapPct : null;
  const tieNames = c.ties.map((t) => t.row.symbol + (c.ties.filter((x) => x.row.symbol === t.row.symbol).length > 1 ? ` (${t.row.issuer})` : ""));
  const maxTie = c.ties.length ? money(Math.max(...c.ties.map((t) => t.extraUsd))) : "";
  const join = (names: string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} ${lang === "es" ? "y" : "and"} ${names.at(-1)}`);
  const plural = c.ties.length > 1;

  if (lang === "es") {
    const head = `${best.symbol} es el menor costo total con ${amt}: ${cost} por acción`;
    const gapPart = gap != null ? `, ${signed(gap)} vs. el cierre est. del ${wd}` : "";
    const tiesFull = c.ties.length ? ` ${join(tieNames)} ${plural ? "cuestan" : "cuesta"} casi lo mismo (≤${maxTie}).` : "";
    const tiesShort = c.ties.length ? ` ${tieNames[0]}${c.ties.length > 1 ? ` y ${c.ties.length - 1} más` : ""} ${plural ? "cuestan" : "cuesta"} casi lo mismo.` : "";
    return [`${head}${gapPart}.${tiesFull}`, `${head}.${tiesFull}`, `${head}.${tiesShort}`, `${head}.`, `${best.symbol}: menor costo total con ${amt}, ${cost}/acción.`];
  }
  const head = `${best.symbol} is the lowest total for ${amt}: ${cost}/share`;
  const gapPart = gap != null ? `, ${signed(gap)} vs ${wd}'s est. close` : "";
  const tiesFull = c.ties.length ? ` ${join(tieNames)} ${plural ? "cost" : "costs"} about the same (≤${maxTie}).` : "";
  const tiesShort = c.ties.length ? ` ${tieNames[0]}${c.ties.length > 1 ? ` and ${c.ties.length - 1} other${c.ties.length > 2 ? "s" : ""}` : ""} ${plural ? "cost" : "costs"} about the same.` : "";
  return [`${head}${gapPart}.${tiesFull}`, `${head}.${tiesFull}`, `${head}.${tiesShort}`, `${head}.`, `${best.symbol}: lowest total for ${amt}, ${cost}/share.`];
}

export function buildSummary(c: CheckData, r: { id: string; root: string; anchored: boolean }, lang: "en" | "es", source?: string): ReceiptSummary {
  const wd = c.reference ? weekday(c.reference.closeAt, lang) : null;
  const all = lines(c, lang, wd);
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
    shortLine: all[level],
    shortLineLevel: level + 1,
    shortLineAlt: all[Math.min(4, level + 1)],
  };
}
