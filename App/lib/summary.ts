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

/** The same sentence in each language. */
export const pick = <T>(lang: Lang, en: T, es: T, pt: T): T => (lang === "es" ? es : lang === "pt" ? pt : en);
/** "0.5" → "0,5" in Portuguese; English and Spanish (es-MX) keep the point. */
const dec = (lang: Lang, s: string) => (lang === "pt" ? s.replace(".", ",") : s);

const list = (lang: Lang, items: string[]) =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} ${pick(lang, "and", "y", "e")} ${items[items.length - 1]}`;
const the = (lang: Lang, t: SummaryToken) => pick(lang, shortIssuer(t.issuer), `el de ${shortIssuer(t.issuer)}`, `o da ${shortIssuer(t.issuer)}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "ok": at least one can be bought. "unknown": no quote arrived, so we can't say. "none": none can be bought. */
export function summaryState(s: Summary): "ok" | "unknown" | "none" {
  if (s.tokens.some((t) => t.buyable)) return "ok";
  return s.tokens.some((t) => t.why === "error" || t.why === "rules") ? "unknown" : "none";
}

/** The one sentence: how many can be bought, and in how many the issuer can move the tokens out of a wallet. */
export function verdictText(lang: Lang, s: Summary): string {
  const state = summaryState(s);
  if (state === "unknown") {
    if (s.tokens.some((t) => t.why === "error"))
      return pick(lang,
        `We couldn't get a quote for ${s.ticker} right now: Jupiter didn't answer in time. That says nothing about the token.`,
        `No pudimos cotizar ${s.ticker} ahora: Jupiter no respondió a tiempo. Eso no dice nada del token.`,
        `Não conseguimos cotar ${s.ticker} agora: a Jupiter não respondeu a tempo. Isso não diz nada sobre o token.`);
    return pick(lang,
      `We couldn't read the rules of the ${s.ticker} tokens on Solana right now. That says nothing about the token.`,
      `No pudimos leer en Solana las reglas de los tokens de ${s.ticker} ahora. Eso no dice nada del token.`,
      `Não conseguimos ler na Solana as regras dos tokens de ${s.ticker} agora. Isso não diz nada sobre o token.`);
  }
  if (state === "none")
    return pick(lang,
      `Right now no ${s.name} token can be bought on Solana with a normal wallet.`,
      `Ahora ningún token de ${s.name} se puede comprar en Solana con una wallet normal.`,
      `Agora nenhum token de ${s.name} pode ser comprado na Solana com uma carteira comum.`);
  const buyable = s.tokens.filter((t) => t.buyable);
  const n = buyable.length;
  const m = s.tokens.length;
  const first = m === 1
    ? pick(lang, `You can buy the ${s.name} token with a normal wallet.`, `Puedes comprar el token de ${s.name} con una wallet normal.`, `Você pode comprar o token de ${s.name} com uma carteira comum.`)
    : n === m
      ? pick(lang, `You can buy all ${m} ${s.name} tokens with a normal wallet.`, `Puedes comprar los ${m} tokens de ${s.name} con una wallet normal.`, `Você pode comprar os ${m} tokens de ${s.name} com uma carteira comum.`)
      : pick(lang, `You can buy ${n} of the ${m} ${s.name} tokens with a normal wallet.`, `Puedes comprar ${n} de los ${m} tokens de ${s.name} con una wallet normal.`, `Você pode comprar ${n} dos ${m} tokens de ${s.name} com uma carteira comum.`);
  if (buyable.some((t) => !t.powers)) return first;
  const k = buyable.filter((t) => t.powers?.move).length;
  const second = n === 1
    ? k
      ? pick(lang, "The issuer can move it out of your wallet.", "El emisor puede sacarlo de tu wallet.", "O emissor pode tirá-lo da sua carteira.")
      : pick(lang, "The issuer can't move it out of your wallet.", "El emisor no puede sacarlo de tu wallet.", "O emissor não pode tirá-lo da sua carteira.")
    : k === 0 ? pick(lang, "On none of them can the issuer move the tokens out of your wallet.", "En ninguno el emisor puede sacarlos de tu wallet.", "Em nenhum deles o emissor pode tirá-los da sua carteira.")
    : k === n ? pick(lang, "On all of them, the issuer can move the tokens out of your wallet.", "En todos, el emisor puede sacarlos de tu wallet.", "Em todos, o emissor pode tirá-los da sua carteira.")
    : pick(lang, `On ${k} of them, the issuer can move the tokens out of your wallet.`, `En ${k} de ellos, el emisor puede sacarlos de tu wallet.`, `Em ${k} deles, o emissor pode tirá-los da sua carteira.`);
  return `${first} ${second}`;
}

/** Fact 1: which ones a normal wallet can buy, and why not the others. */
export function buyFact(lang: Lang, s: Summary): string {
  const yes = s.tokens.filter((t) => t.buyable);
  const parts: string[] = [];
  if (yes.length) {
    const names = list(lang, yes.map((t) => the(lang, t)));
    parts.push(pick(lang, `Yes: ${yes.length === 1 ? "the one from" : "the ones from"} ${names}.`, `Sí: ${names}.`, `Sim: ${names}.`));
  }
  for (const t of s.tokens.filter((x) => !x.buyable)) {
    const who = pick(lang, `The one from ${the(lang, t)}`, cap(the(lang, t)), cap(the(lang, t)));
    parts.push(
      t.why === "approval" ? pick(lang, `${who}, no: issuer-approved wallets only. A normal purchase would fail.`, `${who} no: solo wallets que el emisor ya aprobó. Una compra normal fallaría.`, `${who} não: só carteiras que o emissor já aprovou. Uma compra comum falharia.`)
        : t.why === "paused" ? pick(lang, `${who}, no: the issuer has paused transfers.`, `${who} no: el emisor pausó las transferencias.`, `${who} não: o emissor pausou as transferências.`)
        : t.why === "error" ? pick(lang, `${who}: we couldn't get a quote right now (Jupiter didn't answer). Try again in a minute.`, `${who}: no pudimos cotizarlo ahora (Jupiter no respondió). Reintenta en un minuto.`, `${who}: não conseguimos cotá-lo agora (a Jupiter não respondeu). Tente de novo em um minuto.`)
        : t.why === "rules" ? pick(lang, `${who}: we couldn't read its rules on Solana right now, so it isn't counted. Try again in a minute.`, `${who}: no pudimos leer sus reglas en Solana ahora, así que no lo contamos. Reintenta en un minuto.`, `${who}: não conseguimos ler as regras dele na Solana agora, então ele não entra na conta. Tente de novo em um minuto.`)
        : pick(lang, `${who}, no: Jupiter finds no route to buy it right now.`, `${who} no: Jupiter no encuentra una ruta para comprarlo ahora.`, `${who} não: a Jupiter não encontra uma rota para comprá-lo agora.`),
    );
  }
  return parts.join(" ");
}

/** Fact 2: what each issuer can do with the token, read from the mint. What all share goes first; then what sets them apart. */
export function issuerFact(lang: Lang, s: Summary): string | null {
  const known = s.tokens.filter((t) => t.powers);
  if (!known.length) return null;
  const words: Record<keyof TokenPowers, string> = pick(lang,
    { freeze: "freeze your tokens", pause: "pause transfers", move: "move them out of your wallet" },
    { freeze: "congelar tus tokens", pause: "pausar las transferencias", move: "sacarlos de tu wallet" },
    { freeze: "congelar seus tokens", pause: "pausar as transferências", move: "tirá-los da sua carteira" });
  const keys = ["freeze", "pause", "move"] as const;
  const common = keys.filter((k) => known.every((t) => t.powers![k]));
  const single = known.length === 1;
  const parts: string[] = [];
  if (common.length) {
    const what = list(lang, common.map((k) => words[k]));
    parts.push(pick(lang,
      `${single ? "The issuer can" : "All of them can"} ${what}.`,
      `${single ? "El emisor puede" : "Todos pueden"} ${what}.`,
      `${single ? "O emissor pode" : "Todos podem"} ${what}.`));
  }
  for (const k of keys.filter((x) => !common.includes(x))) {
    const yes = known.filter((t) => t.powers![k]);
    const no = known.filter((t) => !t.powers![k]);
    if (!yes.length) {
      if (k === "move")
        parts.push(single
          ? pick(lang, "It can't move them out of your wallet.", "No puede sacarlos de tu wallet.", "Não pode tirá-los da sua carteira.")
          : pick(lang, "None can move them out of your wallet.", "Ninguno puede sacarlos de tu wallet.", "Nenhum pode tirá-los da sua carteira."));
      continue;
    }
    const also = common.length ? pick(lang, " also", " además", " também") : "";
    const yesList = list(lang, yes.map((t) => the(lang, t)));
    const noList = list(lang, no.map((t) => the(lang, t)));
    parts.push(pick(lang,
      `${yesList} can${also} ${words[k]}; ${noList} can't.`,
      `${cap(yesList)}${also} ${yes.length > 1 ? "pueden" : "puede"} ${words[k]}; ${noList} no.`,
      `${cap(yesList)}${also} ${yes.length > 1 ? "podem" : "pode"} ${words[k]}; ${noList} não.`));
  }
  return parts.join(" ");
}

/** Fact 3: how far the lowest all-in price sits from the estimated close, in dollars of this amount. */
export function priceFact(lang: Lang, s: Summary): string | null {
  if (!s.best) return null;
  const amount = usd(lang, s.amountUsd, 0);
  const n = s.tokens.filter((t) => t.buyable).length;
  const parts: string[] = [];
  const g = s.best.gapPct;
  if (g == null) {
    const per = usd(lang, s.best.costPerShareUsd);
    parts.push(pick(lang,
      `For ${amount}, the lowest price is ${per} per share, fees included.`,
      `Con ${amount}, el precio más bajo sale a ${per} por acción, con comisiones.`,
      `Com ${amount}, o preço mais baixo sai a ${per} por ação, com taxas.`));
  } else if (Math.abs(g) < 0.05) {
    parts.push(pick(lang,
      `Almost nothing: for ${amount} you pay practically the estimated close, fees included.`,
      `Casi nada: con ${amount} pagas prácticamente el cierre estimado, con comisiones.`,
      `Quase nada: com ${amount} você paga praticamente o fechamento estimado, com taxas.`));
  } else {
    const dollars = usd(lang, Math.abs((s.amountUsd * g) / 100));
    const p = `${dec(lang, Math.abs(g).toFixed(1))}%`;
    parts.push(pick(lang,
      `${p} ${g > 0 ? "above" : "below"} the estimated close: about ${dollars} of your ${amount}, fees included.`,
      `${p} ${g > 0 ? "por encima" : "por debajo"} del cierre estimado: unos ${dollars} de tus ${amount}, con comisiones.`,
      `${p} ${g > 0 ? "acima" : "abaixo"} do fechamento estimado: cerca de ${dollars} dos seus ${amount}, com taxas.`));
  }
  if (n > 1 && s.spreadUsd != null) {
    if (s.spreadUsd < 1)
      parts.push(pick(lang,
        `Among the ${n} you can buy, the difference is cents.`,
        `Entre los ${n} que puedes comprar, la diferencia es de centavos.`,
        `Entre os ${n} que você pode comprar, a diferença é de centavos.`));
    else {
      const spread = usd(lang, s.spreadUsd);
      parts.push(pick(lang,
        `Among the ${n} you can buy, the difference reaches ${spread}.`,
        `Entre los ${n} que puedes comprar, la diferencia llega a ${spread}.`,
        `Entre os ${n} que você pode comprar, a diferença chega a ${spread}.`));
    }
  }
  return parts.join(" ");
}

/** The one sentence for a wallet: how many stock tokens it holds, and in how many the issuer can move them out. */
export function walletVerdict(lang: Lang, held: { powers: TokenPowers | null }[], own = true): string {
  const n = held.length;
  const known = held.filter((h) => h.powers);
  const m = known.length;
  const k = known.filter((h) => h.powers!.move).length;
  // "out of" the wallet: "of your wallet", "de tu wallet", "da sua carteira" (Portuguese joins the preposition).
  const w = pick(lang, own ? "your wallet" : "this wallet", own ? "de tu wallet" : "de esta wallet", own ? "da sua carteira" : "desta carteira");
  const first = pick(lang,
    `${own ? "You hold" : "This wallet holds"} ${n} stock token${n === 1 ? "" : "s"}.`,
    `${own ? "Tienes" : "Esta wallet tiene"} ${n} ${n === 1 ? "token de acción" : "tokens de acciones"}.`,
    `${own ? "Você tem" : "Esta carteira tem"} ${n} ${n === 1 ? "token de ação" : "tokens de ações"}.`);
  // Rules that could not be read are never counted as "the issuer can't".
  if (!m)
    return pick(lang,
      `${first} We couldn't read their rules on Solana right now.`,
      `${first} No pudimos leer sus reglas en Solana ahora.`,
      `${first} Não conseguimos ler as regras ${n === 1 ? "dele" : "deles"} na Solana agora.`);
  const all = m === n;
  const lead = all ? "" : pick(lang, ` We could read the rules of ${m} of the ${n}.`, ` Leímos las reglas de ${m} de los ${n}.`, ` Lemos as regras de ${m} dos ${n}.`);
  const one = pick(lang,
    `${all ? "The" : "On that one, the"} issuer ${k ? "can" : "can't"} move it out of ${w}.`,
    `${all ? "El" : "En ese, el"} emisor ${k ? "puede" : "no puede"} sacarlo ${w}.`,
    `${all ? "O" : "Nesse, o"} emissor ${k ? "pode" : "não pode"} tirá-lo ${w}.`);
  const many = k === 0
    ? pick(lang,
      `On none of ${all ? "them" : "those"} can the issuer move the tokens out of ${w}.`,
      `En ninguno${all ? "" : " de esos"} el emisor puede sacarlos ${w}.`,
      `Em nenhum${all ? "" : " desses"} o emissor pode tirá-los ${w}.`)
    : k === m
      ? pick(lang,
        `On all of ${all ? "them" : "those"}, the issuer can move the tokens out of ${w}.`,
        `En todos${all ? "" : " esos"}, el emisor puede sacarlos ${w}.`,
        `Em todos${all ? "" : " esses"}, o emissor pode tirá-los ${w}.`)
      : pick(lang,
        `On ${k} of ${all ? "them" : "those"}, the issuer can move the tokens out of ${w}.`,
        `En ${k} de ${all ? "ellos" : "esos"}, el emisor puede sacarlos ${w}.`,
        `Em ${k} ${all ? "deles" : "desses"}, o emissor pode tirá-los ${w}.`);
  return `${first}${lead} ${m === 1 ? one : many}`;
}

/** The line about a token a normal wallet can't buy, said next to the verdict. */
const blockedLine = (lang: Lang, s: Summary) => {
  const blocked = s.tokens.find((t) => t.why === "approval");
  if (!blocked || summaryState(s) !== "ok") return "";
  const who = shortIssuer(blocked.issuer);
  return pick(lang,
    ` The one from ${who} can't be bought with a normal wallet.`,
    ` El de ${who} no se puede comprar con una wallet normal.`,
    ` O da ${who} não pode ser comprado com uma carteira comum.`);
};

/** A short text for a chat group: what the check found, then the link. */
export function chatText(lang: Lang, s: Summary): string {
  const extra = blockedLine(lang, s);
  const verdict = verdictText(lang, s);
  return pick(lang,
    `I checked ${s.name} on Solana before buying. ${verdict}${extra} Checked on Tadashi; not investment advice.`,
    `Revisé ${s.name} en Solana antes de comprar. ${verdict}${extra} Revisado con Tadashi; no es consejo de inversión.`,
    `Verifiquei ${s.name} na Solana antes de comprar. ${verdict}${extra} Verificado com o Tadashi; não é recomendação de investimento.`);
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
  const extra = blockedLine(lang, s);
  const open = pick(lang,
    `I checked ${s.name} on Solana before buying. `,
    `Revisé ${s.name} en Solana antes de comprar. `,
    `Verifiquei ${s.name} na Solana antes de comprar. `);
  const tail = pick(lang,
    ` Checked with ${X_HANDLES.product} by ${X_HANDLES.hub}. Not investment advice.`,
    ` Revisado con ${X_HANDLES.product} de ${X_HANDLES.hub}. No es consejo de inversión.`,
    ` Verificado com ${X_HANDLES.product} da ${X_HANDLES.hub}. Não é recomendação de investimento.`);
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
