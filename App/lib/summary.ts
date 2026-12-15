// The answer of a check in plain words: one sentence and three facts (can you buy it, what the issuer can do, how much
// over the estimated close). Facts only, never a recommendation. Pure: the page, the receipt and the share cards all use it.
import { usd, type Lang } from "@/lib/i18n";

export type BlockWhy = "approval" | "paused" | "no-route" | "error" | "rules";
export interface TokenPowers { freeze: boolean; move: boolean; pause: boolean }
export interface SummaryToken {
  issuer: string;
  symbol: string;
  buyable: boolean;
  why: BlockWhy | null; // why it can't be bought. "error" (no quote arrived) and "rules" (the mint could not be read) are not facts about the token
  powers: TokenPowers | null; // null when the mint could not be read
}
export interface Summary {
  ticker: string;
  name: string;
  amountUsd: number;
  closed: boolean;
  tokens: SummaryToken[];
  best: { issuer: string; symbol: string; costPerShareUsd: number; gapPct: number | null } | null;
  /** The most a buyable token costs over the lowest one, for this amount. */
  spreadUsd: number | null;
}

/** "Ondo Finance" → "Ondo": how people name the token ("the Ondo one"). */
export const shortIssuer = (issuer: string) => issuer.split(" ")[0];

const list = (lang: Lang, items: string[]) =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} ${lang === "es" ? "y" : "and"} ${items[items.length - 1]}`;
const the = (lang: Lang, t: SummaryToken) => (lang === "es" ? `el de ${shortIssuer(t.issuer)}` : shortIssuer(t.issuer));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "ok": at least one can be bought. "unknown": no quote arrived, so we can't say. "none": none can be bought. */
export function summaryState(s: Summary): "ok" | "unknown" | "none" {
  if (s.tokens.some((t) => t.buyable)) return "ok";
  return s.tokens.some((t) => t.why === "error" || t.why === "rules") ? "unknown" : "none";
}

/** The one sentence: how many can be bought, and in how many the issuer can move the tokens out of a wallet. */
export function verdictText(lang: Lang, s: Summary): string {
  const es = lang === "es";
  const state = summaryState(s);
  if (state === "unknown") {
    if (s.tokens.some((t) => t.why === "error"))
      return es
        ? `No pudimos cotizar ${s.ticker} ahora: Jupiter no respondió a tiempo. Eso no dice nada del token.`
        : `We couldn't get a quote for ${s.ticker} right now: Jupiter didn't answer in time. That says nothing about the token.`;
    return es
      ? `No pudimos leer en Solana las reglas de los tokens de ${s.ticker} ahora. Eso no dice nada del token.`
      : `We couldn't read the rules of the ${s.ticker} tokens on Solana right now. That says nothing about the token.`;
  }
  if (state === "none")
    return es
      ? `Ahora ningún token de ${s.name} se puede comprar en Solana con una wallet normal.`
      : `Right now no ${s.name} token can be bought on Solana with a normal wallet.`;
  const buyable = s.tokens.filter((t) => t.buyable);
  const n = buyable.length;
  const m = s.tokens.length;
  const first = es
    ? m === 1 ? `Puedes comprar el token de ${s.name} con una wallet normal.`
      : n === m ? `Puedes comprar los ${m} tokens de ${s.name} con una wallet normal.`
      : `Puedes comprar ${n} de los ${m} tokens de ${s.name} con una wallet normal.`
    : m === 1 ? `You can buy the ${s.name} token with a normal wallet.`
      : n === m ? `You can buy all ${m} ${s.name} tokens with a normal wallet.`
      : `You can buy ${n} of the ${m} ${s.name} tokens with a normal wallet.`;
  if (buyable.some((t) => !t.powers)) return first;
  const k = buyable.filter((t) => t.powers?.move).length;
  const second = es
    ? n === 1 ? (k ? "El emisor puede sacarlo de tu wallet." : "El emisor no puede sacarlo de tu wallet.")
      : k === 0 ? "En ninguno el emisor puede sacarlos de tu wallet."
      : k === n ? "En todos, el emisor puede sacarlos de tu wallet."
      : `En ${k} de ellos, el emisor puede sacarlos de tu wallet.`
    : n === 1 ? (k ? "The issuer can move it out of your wallet." : "The issuer can't move it out of your wallet.")
      : k === 0 ? "On none of them can the issuer move the tokens out of your wallet."
      : k === n ? "On all of them, the issuer can move the tokens out of your wallet."
      : `On ${k} of them, the issuer can move the tokens out of your wallet.`;
  return `${first} ${second}`;
}

/** Fact 1: which ones a normal wallet can buy, and why not the others. */
export function buyFact(lang: Lang, s: Summary): string {
  const es = lang === "es";
  const yes = s.tokens.filter((t) => t.buyable);
  const parts: string[] = [];
  if (yes.length) parts.push(es ? `Sí: ${list(lang, yes.map((t) => the(lang, t)))}.` : `Yes: ${yes.length === 1 ? "the one from" : "the ones from"} ${list(lang, yes.map((t) => the(lang, t)))}.`);
  for (const t of s.tokens.filter((x) => !x.buyable)) {
    const who = es ? cap(the(lang, t)) : `The one from ${the(lang, t)}`;
    parts.push(
      t.why === "approval" ? (es ? `${who} no: solo wallets que el emisor ya aprobó. Una compra normal fallaría.` : `${who}, no: issuer-approved wallets only. A normal purchase would fail.`)
        : t.why === "paused" ? (es ? `${who} no: el emisor pausó las transferencias.` : `${who}, no: the issuer has paused transfers.`)
        : t.why === "error" ? (es ? `${who}: no pudimos cotizarlo ahora (Jupiter no respondió). Reintenta en un minuto.` : `${who}: we couldn't get a quote right now (Jupiter didn't answer). Try again in a minute.`)
        : t.why === "rules" ? (es ? `${who}: no pudimos leer sus reglas en Solana ahora, así que no lo contamos. Reintenta en un minuto.` : `${who}: we couldn't read its rules on Solana right now, so it isn't counted. Try again in a minute.`)
        : (es ? `${who} no: Jupiter no encuentra una ruta para comprarlo ahora.` : `${who}, no: Jupiter finds no route to buy it right now.`),
    );
  }
  return parts.join(" ");
}

/** Fact 2: what each issuer can do with the token, read from the mint. What all share goes first; then what sets them apart. */
export function issuerFact(lang: Lang, s: Summary): string | null {
  const es = lang === "es";
  const known = s.tokens.filter((t) => t.powers);
  if (!known.length) return null;
  const words: Record<keyof TokenPowers, string> = es
    ? { freeze: "congelar tus tokens", pause: "pausar las transferencias", move: "sacarlos de tu wallet" }
    : { freeze: "freeze your tokens", pause: "pause transfers", move: "move them out of your wallet" };
  const keys = ["freeze", "pause", "move"] as const;
  const common = keys.filter((k) => known.every((t) => t.powers![k]));
  const single = known.length === 1;
  const parts: string[] = [];
  if (common.length) parts.push(es ? `${single ? "El emisor puede" : "Todos pueden"} ${list(lang, common.map((k) => words[k]))}.` : `${single ? "The issuer can" : "All of them can"} ${list(lang, common.map((k) => words[k]))}.`);
  for (const k of keys.filter((x) => !common.includes(x))) {
    const yes = known.filter((t) => t.powers![k]);
    const no = known.filter((t) => !t.powers![k]);
    if (!yes.length) {
      if (k === "move") parts.push(es ? (single ? "No puede sacarlos de tu wallet." : "Ninguno puede sacarlos de tu wallet.") : (single ? "It can't move them out of your wallet." : "None can move them out of your wallet."));
      continue;
    }
    const also = common.length ? (es ? " además" : " also") : "";
    parts.push(
      es
        ? `${cap(list(lang, yes.map((t) => the(lang, t))))}${also} ${yes.length > 1 ? "pueden" : "puede"} ${words[k]}; ${list(lang, no.map((t) => the(lang, t)))} no.`
        : `${list(lang, yes.map((t) => the(lang, t)))} can${also} ${words[k]}; ${list(lang, no.map((t) => the(lang, t)))} can't.`,
    );
  }
  return parts.join(" ");
}

/** Fact 3: how far the lowest all-in price sits from the estimated close, in dollars of this amount. */
export function priceFact(lang: Lang, s: Summary): string | null {
  const es = lang === "es";
  if (!s.best) return null;
  const amount = usd(lang, s.amountUsd, 0);
  const n = s.tokens.filter((t) => t.buyable).length;
  const parts: string[] = [];
  const g = s.best.gapPct;
  if (g == null) {
    parts.push(es ? `Con ${amount}, el precio más bajo sale a ${usd(lang, s.best.costPerShareUsd)} por acción, con comisiones.` : `For ${amount}, the lowest price is ${usd(lang, s.best.costPerShareUsd)} per share, fees included.`);
  } else if (Math.abs(g) < 0.05) {
    parts.push(es ? `Casi nada: con ${amount} pagas prácticamente el cierre estimado, con comisiones.` : `Almost nothing: for ${amount} you pay practically the estimated close, fees included.`);
  } else {
    const dollars = usd(lang, Math.abs((s.amountUsd * g) / 100));
    const p = `${Math.abs(g).toFixed(1)}%`;
    parts.push(
      es
        ? `${p} ${g > 0 ? "por encima" : "por debajo"} del cierre estimado: unos ${dollars} de tus ${amount}, con comisiones.`
        : `${p} ${g > 0 ? "above" : "below"} the estimated close: about ${dollars} of your ${amount}, fees included.`,
    );
  }
  if (n > 1 && s.spreadUsd != null) {
    parts.push(
      s.spreadUsd < 1
        ? (es ? `Entre los ${n} que puedes comprar, la diferencia es de centavos.` : `Among the ${n} you can buy, the difference is cents.`)
        : (es ? `Entre los ${n} que puedes comprar, la diferencia llega a ${usd(lang, s.spreadUsd)}.` : `Among the ${n} you can buy, the difference reaches ${usd(lang, s.spreadUsd)}.`),
    );
  }
  return parts.join(" ");
}

/** The one sentence for a wallet: how many stock tokens it holds, and in how many the issuer can move them out. */
export function walletVerdict(lang: Lang, held: { powers: TokenPowers | null }[], own = true): string {
  const es = lang === "es";
  const n = held.length;
  const known = held.filter((h) => h.powers);
  const m = known.length;
  const k = known.filter((h) => h.powers!.move).length;
  const w = es ? (own ? "tu wallet" : "esta wallet") : own ? "your wallet" : "this wallet";
  const first = es
    ? `${own ? "Tienes" : "Esta wallet tiene"} ${n} ${n === 1 ? "token de acción" : "tokens de acciones"}.`
    : `${own ? "You hold" : "This wallet holds"} ${n} stock token${n === 1 ? "" : "s"}.`;
  // Rules that could not be read are never counted as "the issuer can't".
  if (!m) return es ? `${first} No pudimos leer sus reglas en Solana ahora.` : `${first} We couldn't read their rules on Solana right now.`;
  const all = m === n;
  const lead = all ? "" : es ? ` Leímos las reglas de ${m} de los ${n}.` : ` We could read the rules of ${m} of the ${n}.`;
  const one = es
    ? `${all ? "El" : "En ese, el"} emisor ${k ? "puede" : "no puede"} sacarlo de ${w}.`
    : `${all ? "The" : "On that one, the"} issuer ${k ? "can" : "can't"} move it out of ${w}.`;
  const many = es
    ? k === 0 ? `En ninguno${all ? "" : " de esos"} el emisor puede sacarlos de ${w}.`
      : k === m ? `En todos${all ? "" : " esos"}, el emisor puede sacarlos de ${w}.`
      : `En ${k} de ${all ? "ellos" : "esos"}, el emisor puede sacarlos de ${w}.`
    : k === 0 ? `On none of ${all ? "them" : "those"} can the issuer move the tokens out of ${w}.`
      : k === m ? `On all of ${all ? "them" : "those"}, the issuer can move the tokens out of ${w}.`
      : `On ${k} of ${all ? "them" : "those"}, the issuer can move the tokens out of ${w}.`;
  return `${first}${lead} ${m === 1 ? one : many}`;
}

/** A short text for a chat group: what the check found, then the link. */
export function chatText(lang: Lang, s: Summary): string {
  const es = lang === "es";
  const blocked = s.tokens.find((t) => t.why === "approval");
  const extra = blocked && summaryState(s) === "ok"
    ? (es ? ` El de ${shortIssuer(blocked.issuer)} no se puede comprar con una wallet normal.` : ` The one from ${shortIssuer(blocked.issuer)} can't be bought with a normal wallet.`)
    : "";
  return es
    ? `Revisé ${s.name} en Solana antes de comprar. ${verdictText(lang, s)}${extra} Revisado con Tadashi; no es consejo de inversión.`
    : `I checked ${s.name} on Solana before buying. ${verdictText(lang, s)}${extra} Checked on Tadashi; not investment advice.`;
}

/** Tadashi's and PerkOS on Solana's accounts on X, named in every post made from the app. */
export const X_HANDLES = { product: "@PerkOS_Tadashi", hub: "@PerkOS_Solana" } as const;
/** X counts any link as 23 characters; the post is the text, a space and the link. */
export const X_LIMIT = 280;
const X_LINK = 23;

/**
 * The post for X: what the check found, who checked it, and the disclaimer, always inside X's limit with the link.
 * When the full text is too long it drops, in order, the opening line, then the blocked-token line.
 */
export function xText(lang: Lang, s: Summary): string {
  const es = lang === "es";
  const blocked = s.tokens.find((t) => t.why === "approval");
  const extra = blocked && summaryState(s) === "ok"
    ? (es ? ` El de ${shortIssuer(blocked.issuer)} no se puede comprar con una wallet normal.` : ` The one from ${shortIssuer(blocked.issuer)} can't be bought with a normal wallet.`)
    : "";
  const open = es ? `Revisé ${s.name} en Solana antes de comprar. ` : `I checked ${s.name} on Solana before buying. `;
  const tail = es
    ? ` Revisado con ${X_HANDLES.product} de ${X_HANDLES.hub}. No es consejo de inversión.`
    : ` Checked with ${X_HANDLES.product} by ${X_HANDLES.hub}. Not investment advice.`;
  const verdict = verdictText(lang, s);
  const fits = (t: string) => t.length + 1 + X_LINK <= X_LIMIT;
  const options = [`${open}${verdict}${extra}${tail}`, `${verdict}${extra}${tail}`, `${verdict}${tail}`];
  return options.find(fits) ?? options[options.length - 1];
}

/** A receipt body (lib/receipt.ts) back into a summary. Receipts made before 14 Dec 2026 carry no issuer powers. */
export function summaryFromReceipt(b: {
  ticker: string; name?: string; amountUsd: number; market?: string;
  versions: { symbol: string; issuer: string; available: boolean; blocked: string | null; costPerShareUsd: number | null; costGapPct: number | null; powers?: TokenPowers | null }[];
  best: { symbol: string; issuer: string; costPerShareUsd: number } | null;
}): Summary {
  const why = (x: string | null): BlockWhy | null =>
    x === "issuer-approval" ? "approval" : x === "paused" ? "paused" : x === "error" ? "error" : x === "rules-unread" ? "rules" : x === "no-route" ? "no-route" : null;
  const tokens: SummaryToken[] = b.versions.map((v) => ({ issuer: v.issuer, symbol: v.symbol, buyable: v.available, why: v.available ? null : (why(v.blocked) ?? "no-route"), powers: v.powers ?? null }));
  const bestRow = b.best ? b.versions.find((v) => v.symbol === b.best!.symbol && v.issuer === b.best!.issuer) : undefined;
  const costs = b.versions.filter((v) => v.available && v.costPerShareUsd).map((v) => v.costPerShareUsd as number);
  const spreadUsd = b.best && costs.length > 1 ? b.amountUsd * (Math.max(...costs) / b.best.costPerShareUsd - 1) : null;
  return {
    ticker: b.ticker,
    name: b.name ?? b.ticker,
    amountUsd: b.amountUsd,
    closed: b.market === "closed",
    tokens,
    best: b.best ? { ...b.best, gapPct: bestRow?.costGapPct ?? null } : null,
    spreadUsd,
  };
}
