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
  /** A buyable token priced away from the others of the same stock (median of the others; 3 or more buyable). */
  outlier?: { issuer: string; symbol: string; pct: number } | null;
  /** How much the stock usually moves in a day (median of 90 days), to say when the gap is more than that. */
  typicalMovePct?: number | null;
  /** The lowest all-in price against the real stock on the exchange right now (only while it's open and a source is set). */
  live?: { gapPct: number; source: string } | null;
}

/** Past this, a token is "away from the others"; and a gap counts as unusual past 1.5 normal days (never under 0.5%). */
export const OUTLIER_PCT = 0.5;
export const unusualGap = (gapPct: number | null | undefined, typical: number | null | undefined) =>
  gapPct != null && typical != null && Math.abs(gapPct) > Math.max(1.5 * typical, 0.5);

/** "Ondo Finance" → "Ondo": how people name the token ("the Ondo one"). */
export const shortIssuer = (issuer: string) => issuer.split(" ")[0];

/** The same sentence in each language. */
export const pick = <T>(lang: Lang, en: T, es: T, pt: T, ja: T): T => (lang === "es" ? es : lang === "pt" ? pt : lang === "ja" ? ja : en);
/** "0.5" → "0,5" in Portuguese; English, Spanish (es-MX) and Japanese keep the point. */
const dec = (lang: Lang, s: string) => (lang === "pt" ? s.replace(".", ",") : s);
/** Between two sentences: a space, except in Japanese, where "。" already separates them. */
const sp = (lang: Lang) => (lang === "ja" ? "" : " ");

/** "A, B and C"; in Japanese "AとB" for two and "A、B、C" for more. */
const list = (lang: Lang, items: string[]) =>
  items.length <= 1 ? (items[0] ?? "")
    : lang === "ja" ? (items.length === 2 ? items.join("と") : items.join("、"))
    : `${items.slice(0, -1).join(", ")} ${pick(lang, "and", "y", "e", "")} ${items[items.length - 1]}`;
/** In Japanese the bare issuer: lists add "のトークン" once at the end ("xStocks、Ondo、Backpackのトークン"). */
const the = (lang: Lang, t: SummaryToken) => pick(lang, shortIssuer(t.issuer), `el de ${shortIssuer(t.issuer)}`, `o da ${shortIssuer(t.issuer)}`, shortIssuer(t.issuer));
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
        `Não conseguimos cotar ${s.ticker} agora: a Jupiter não respondeu a tempo. Isso não diz nada sobre o token.`,
        `${s.ticker}の見積もりを今は取得できませんでした。Jupiterが時間内に応答しませんでした。トークン自体に問題があるという意味ではありません。`);
    return pick(lang,
      `We couldn't read the rules of the ${s.ticker} tokens on Solana right now. That says nothing about the token.`,
      `No pudimos leer en Solana las reglas de los tokens de ${s.ticker} ahora. Eso no dice nada del token.`,
      `Não conseguimos ler na Solana as regras dos tokens de ${s.ticker} agora. Isso não diz nada sobre o token.`,
      `Solana上の${s.ticker}のトークンのルールを今は読み取れませんでした。トークン自体に問題があるという意味ではありません。`);
  }
  if (state === "none")
    return pick(lang,
      `Right now no ${s.name} token can be bought on Solana with a normal wallet.`,
      `Ahora ningún token de ${s.name} se puede comprar en Solana con una wallet normal.`,
      `Agora nenhum token de ${s.name} pode ser comprado na Solana com uma carteira comum.`,
      `今は、Solana上の${s.name}のトークンはどれも通常のウォレットでは購入できません。`);
  const buyable = s.tokens.filter((t) => t.buyable);
  const n = buyable.length;
  const m = s.tokens.length;
  const first = m === 1
    ? pick(lang, `You can buy the ${s.name} token with a normal wallet.`, `Puedes comprar el token de ${s.name} con una wallet normal.`, `Você pode comprar o token de ${s.name} com uma carteira comum.`,
      `${s.name}のトークンは通常のウォレットで購入できます。`)
    : n === m
      ? pick(lang, `You can buy all ${m} ${s.name} tokens with a normal wallet.`, `Puedes comprar los ${m} tokens de ${s.name} con una wallet normal.`, `Você pode comprar os ${m} tokens de ${s.name} com uma carteira comum.`,
        `${s.name}のトークン${m}種類は、すべて通常のウォレットで購入できます。`)
      : pick(lang, `You can buy ${n} of the ${m} ${s.name} tokens with a normal wallet.`, `Puedes comprar ${n} de los ${m} tokens de ${s.name} con una wallet normal.`, `Você pode comprar ${n} dos ${m} tokens de ${s.name} com uma carteira comum.`,
        `${s.name}のトークン${m}種類のうち${n}種類は、通常のウォレットで購入できます。`);
  if (buyable.some((t) => !t.powers)) return first;
  const k = buyable.filter((t) => t.powers?.move).length;
  const second = n === 1
    ? k
      ? pick(lang, "The issuer can move it out of your wallet.", "El emisor puede sacarlo de tu wallet.", "O emissor pode tirá-lo da sua carteira.", "発行体は、このトークンをウォレットから移動できます。")
      : pick(lang, "The issuer can't move it out of your wallet.", "El emisor no puede sacarlo de tu wallet.", "O emissor não pode tirá-lo da sua carteira.", "発行体は、このトークンをウォレットから移動できません。")
    : k === 0 ? pick(lang, "On none of them can the issuer move the tokens out of your wallet.", "En ninguno el emisor puede sacarlos de tu wallet.", "Em nenhum deles o emissor pode tirá-los da sua carteira.", "どれも、発行体がトークンをウォレットから移動することはできません。")
    : k === n ? pick(lang, "On all of them, the issuer can move the tokens out of your wallet.", "En todos, el emisor puede sacarlos de tu wallet.", "Em todos, o emissor pode tirá-los da sua carteira.", "どれも、発行体がトークンをウォレットから移動できます。")
    : pick(lang, `On ${k} of them, the issuer can move the tokens out of your wallet.`, `En ${k} de ellos, el emisor puede sacarlos de tu wallet.`, `Em ${k} deles, o emissor pode tirá-los da sua carteira.`, `そのうち${k}種類は、発行体がトークンをウォレットから移動できます。`);
  return `${first}${sp(lang)}${second}`;
}

/** Fact 1: which ones a normal wallet can buy, and why not the others. */
export function buyFact(lang: Lang, s: Summary): string {
  const yes = s.tokens.filter((t) => t.buyable);
  const parts: string[] = [];
  if (yes.length) {
    const names = list(lang, yes.map((t) => the(lang, t)));
    parts.push(pick(lang, `Yes: ${yes.length === 1 ? "the one from" : "the ones from"} ${names}.`, `Sí: ${names}.`, `Sim: ${names}.`, `購入できるのは、${names}のトークンです。`));
  }
  for (const t of s.tokens.filter((x) => !x.buyable)) {
    const who = pick(lang, `The one from ${the(lang, t)}`, cap(the(lang, t)), cap(the(lang, t)), `${the(lang, t)}のトークン`);
    parts.push(
      t.why === "approval" ? pick(lang, `${who}, no: issuer-approved wallets only. A normal purchase would fail.`, `${who} no: solo wallets que el emisor ya aprobó. Una compra normal fallaría.`, `${who} não: só carteiras que o emissor já aprovou. Uma compra comum falharia.`,
        `${who}は購入できません。発行体の承認済みウォレットのみが対象で、通常の購入は失敗します。`)
        : t.why === "paused" ? pick(lang, `${who}, no: the issuer has paused transfers.`, `${who} no: el emisor pausó las transferencias.`, `${who} não: o emissor pausou as transferências.`,
          `${who}は購入できません。発行体が送金を一時停止しています。`)
        : t.why === "error" ? pick(lang, `${who}: we couldn't get a quote right now (Jupiter didn't answer). Try again in a minute.`, `${who}: no pudimos cotizarlo ahora (Jupiter no respondió). Reintenta en un minuto.`, `${who}: não conseguimos cotá-lo agora (a Jupiter não respondeu). Tente de novo em um minuto.`,
          `${who}は、今は見積もりを取得できませんでした（Jupiterが応答しませんでした）。1分後にもう一度お試しください。`)
        : t.why === "rules" ? pick(lang, `${who}: we couldn't read its rules on Solana right now, so it isn't counted. Try again in a minute.`, `${who}: no pudimos leer sus reglas en Solana ahora, así que no lo contamos. Reintenta en un minuto.`, `${who}: não conseguimos ler as regras dele na Solana agora, então ele não entra na conta. Tente de novo em um minuto.`,
          `${who}は、今はSolana上のルールを読み取れなかったため、数に入れていません。1分後にもう一度お試しください。`)
        : pick(lang, `${who}, no: Jupiter finds no route to buy it right now.`, `${who} no: Jupiter no encuentra una ruta para comprarlo ahora.`, `${who} não: a Jupiter não encontra uma rota para comprá-lo agora.`,
          `${who}は購入できません。今はJupiterで購入ルートが見つかりません。`),
    );
  }
  return parts.join(sp(lang));
}

/** Fact 2: what each issuer can do with the token, read from the mint. What all share goes first; then what sets them apart. */
export function issuerFact(lang: Lang, s: Summary): string | null {
  const known = s.tokens.filter((t) => t.powers);
  if (!known.length) return null;
  const words: Record<keyof TokenPowers, string> = pick(lang,
    { freeze: "freeze your tokens", pause: "pause transfers", move: "move them out of your wallet" },
    { freeze: "congelar tus tokens", pause: "pausar las transferencias", move: "sacarlos de tu wallet" },
    { freeze: "congelar seus tokens", pause: "pausar as transferências", move: "tirá-los da sua carteira" },
    // Japanese says each power as a noun: "〜ができます".
    { freeze: "トークンの凍結", pause: "送金の一時停止", move: "ウォレットからのトークンの移動" });
  const keys = ["freeze", "pause", "move"] as const;
  const common = keys.filter((k) => known.every((t) => t.powers![k]));
  const single = known.length === 1;
  const parts: string[] = [];
  if (common.length) {
    const what = list(lang, common.map((k) => words[k]));
    parts.push(pick(lang,
      `${single ? "The issuer can" : "All of them can"} ${what}.`,
      `${single ? "El emisor puede" : "Todos pueden"} ${what}.`,
      `${single ? "O emissor pode" : "Todos podem"} ${what}.`,
      `${single ? "発行体は" : "どの発行体も"}${what}ができます。`));
  }
  for (const k of keys.filter((x) => !common.includes(x))) {
    const yes = known.filter((t) => t.powers![k]);
    const no = known.filter((t) => !t.powers![k]);
    if (!yes.length) {
      if (k === "move")
        parts.push(single
          ? pick(lang, "It can't move them out of your wallet.", "No puede sacarlos de tu wallet.", "Não pode tirá-los da sua carteira.", "ウォレットからのトークンの移動はできません。")
          : pick(lang, "None can move them out of your wallet.", "Ninguno puede sacarlos de tu wallet.", "Nenhum pode tirá-los da sua carteira.", "どの発行体も、ウォレットからのトークンの移動はできません。"));
      continue;
    }
    const also = common.length ? pick(lang, " also", " además", " também", "も") : "";
    const yesList = list(lang, yes.map((t) => the(lang, t)));
    const noList = list(lang, no.map((t) => the(lang, t)));
    parts.push(pick(lang,
      `${yesList} can${also} ${words[k]}; ${noList} can't.`,
      `${cap(yesList)}${also} ${yes.length > 1 ? "pueden" : "puede"} ${words[k]}; ${noList} no.`,
      `${cap(yesList)}${also} ${yes.length > 1 ? "podem" : "pode"} ${words[k]}; ${noList} não.`,
      `${yesList}は${words[k]}${also || "が"}できますが、${noList}はできません。`));
  }
  return parts.join(sp(lang));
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
      `Com ${amount}, o preço mais baixo sai a ${per} por ação, com taxas.`,
      `${amount}の場合、最も低い価格は1株あたり${per}です（手数料込み）。`));
  } else if (Math.abs(g) < 0.05) {
    parts.push(pick(lang,
      `Almost nothing: for ${amount} you pay practically the estimated close, fees included.`,
      `Casi nada: con ${amount} pagas prácticamente el cierre estimado, con comisiones.`,
      `Quase nada: com ${amount} você paga praticamente o fechamento estimado, com taxas.`,
      `差はほとんどありません。${amount}の場合、支払う価格はほぼ推定終値どおりです（手数料込み）。`));
  } else {
    const dollars = usd(lang, Math.abs((s.amountUsd * g) / 100));
    const p = `${dec(lang, Math.abs(g).toFixed(1))}%`;
    parts.push(pick(lang,
      `${p} ${g > 0 ? "above" : "below"} the estimated close: about ${dollars} of your ${amount}, fees included.`,
      `${p} ${g > 0 ? "por encima" : "por debajo"} del cierre estimado: unos ${dollars} de tus ${amount}, con comisiones.`,
      `${p} ${g > 0 ? "acima" : "abaixo"} do fechamento estimado: cerca de ${dollars} dos seus ${amount}, com taxas.`,
      `推定終値より${p}${g > 0 ? "高い" : "低い"}価格です。${amount}のうち約${dollars}にあたります（手数料込み）。`));
  }
  if (unusualGap(g, s.typicalMovePct)) {
    const t = `${dec(lang, s.typicalMovePct!.toFixed(1))}%`;
    parts.push(pick(lang,
      `That's more than a normal day's move for ${s.name} (about ${t}).`,
      `Es más que el movimiento de un día normal de ${s.name} (cerca de ${t}).`,
      `É mais do que o movimento de um dia normal de ${s.name} (cerca de ${t}).`,
      `これは${s.name}の通常の1日の値動き（約${t}）より大きい差です。`));
  }
  if (s.live) {
    const l = s.live.gapPct;
    if (Math.abs(l) < 0.05)
      parts.push(pick(lang,
        `Against ${s.ticker} on the exchange right now: practically the same.`,
        `Contra ${s.ticker} en la bolsa ahora mismo: prácticamente igual.`,
        `Contra ${s.ticker} na bolsa agora: praticamente igual.`,
        `取引所の${s.ticker}の現在値とほぼ同じです。`));
    else {
      const lp = `${dec(lang, Math.abs(l).toFixed(2))}%`;
      parts.push(pick(lang,
        `Against ${s.ticker} on the exchange right now: ${lp} ${l > 0 ? "above" : "below"}.`,
        `Contra ${s.ticker} en la bolsa ahora mismo: ${lp} ${l > 0 ? "por encima" : "por debajo"}.`,
        `Contra ${s.ticker} na bolsa agora: ${lp} ${l > 0 ? "acima" : "abaixo"}.`,
        `取引所の${s.ticker}の現在値より${lp}${l > 0 ? "高い" : "低い"}です。`));
    }
  }
  if (n > 1 && s.spreadUsd != null) {
    if (s.spreadUsd < 1)
      parts.push(pick(lang,
        `Among the ${n} you can buy, the difference is cents.`,
        `Entre los ${n} que puedes comprar, la diferencia es de centavos.`,
        `Entre os ${n} que você pode comprar, a diferença é de centavos.`,
        `購入できる${n}種類の間の差は、数セント程度です。`));
    else {
      const spread = usd(lang, s.spreadUsd);
      parts.push(pick(lang,
        `Among the ${n} you can buy, the difference reaches ${spread}.`,
        `Entre los ${n} que puedes comprar, la diferencia llega a ${spread}.`,
        `Entre os ${n} que você pode comprar, a diferença chega a ${spread}.`,
        `購入できる${n}種類の間の差は、最大${spread}です。`));
    }
  }
  if (s.outlier) {
    const o = s.outlier;
    const op = `${dec(lang, Math.abs(o.pct).toFixed(1))}%`;
    const who = shortIssuer(o.issuer);
    parts.push(pick(lang,
      `${o.symbol} from ${who} is ${op} ${o.pct > 0 ? "above" : "below"} the other ${s.name} tokens.`,
      `El ${o.symbol} de ${who} está ${op} ${o.pct > 0 ? "por encima" : "por debajo"} de los otros tokens de ${s.name}.`,
      `O ${o.symbol} da ${who} está ${op} ${o.pct > 0 ? "acima" : "abaixo"} dos outros tokens de ${s.name}.`,
      `${who}の${o.symbol}は、ほかの${s.name}トークンより${op}${o.pct > 0 ? "高い" : "低い"}です。`));
  }
  return parts.join(sp(lang));
}

/** The one sentence for a wallet: how many stock tokens it holds, and in how many the issuer can move them out. */
export function walletVerdict(lang: Lang, held: { powers: TokenPowers | null }[], own = true): string {
  const n = held.length;
  const known = held.filter((h) => h.powers);
  const m = known.length;
  const k = known.filter((h) => h.powers!.move).length;
  // "out of" the wallet: "of your wallet", "de tu wallet", "da sua carteira" (Portuguese joins the preposition).
  const w = pick(lang, own ? "your wallet" : "this wallet", own ? "de tu wallet" : "de esta wallet", own ? "da sua carteira" : "desta carteira", own ? "ウォレット" : "このウォレット");
  const first = pick(lang,
    `${own ? "You hold" : "This wallet holds"} ${n} stock token${n === 1 ? "" : "s"}.`,
    `${own ? "Tienes" : "Esta wallet tiene"} ${n} ${n === 1 ? "token de acción" : "tokens de acciones"}.`,
    `${own ? "Você tem" : "Esta carteira tem"} ${n} ${n === 1 ? "token de ação" : "tokens de ações"}.`,
    `${own ? "" : "このウォレットは"}トークン化株式を${n}種類保有しています。`);
  // Rules that could not be read are never counted as "the issuer can't".
  if (!m)
    return pick(lang,
      `${first} We couldn't read their rules on Solana right now.`,
      `${first} No pudimos leer sus reglas en Solana ahora.`,
      `${first} Não conseguimos ler as regras ${n === 1 ? "dele" : "deles"} na Solana agora.`,
      `${first}今はSolana上のルールを読み取れませんでした。`);
  const all = m === n;
  const lead = all ? "" : pick(lang, ` We could read the rules of ${m} of the ${n}.`, ` Leímos las reglas de ${m} de los ${n}.`, ` Lemos as regras de ${m} dos ${n}.`, `${n}種類のうち${m}種類のルールを読み取れました。`);
  const one = pick(lang,
    `${all ? "The" : "On that one, the"} issuer ${k ? "can" : "can't"} move it out of ${w}.`,
    `${all ? "El" : "En ese, el"} emisor ${k ? "puede" : "no puede"} sacarlo ${w}.`,
    `${all ? "O" : "Nesse, o"} emissor ${k ? "pode" : "não pode"} tirá-lo ${w}.`,
    `${all ? "発行体は、このトークンを" : "そのトークンは、発行体が"}${w}から移動${k ? "できます" : "できません"}。`);
  // Japanese: "どれも" (all of them) or "読み取れたものはどれも" (all of those whose rules were read).
  const jaAll = all ? "どれも" : "読み取れたものはどれも";
  const many = k === 0
    ? pick(lang,
      `On none of ${all ? "them" : "those"} can the issuer move the tokens out of ${w}.`,
      `En ninguno${all ? "" : " de esos"} el emisor puede sacarlos ${w}.`,
      `Em nenhum${all ? "" : " desses"} o emissor pode tirá-los ${w}.`,
      `${jaAll}、発行体がトークンを${w}から移動することはできません。`)
    : k === m
      ? pick(lang,
        `On all of ${all ? "them" : "those"}, the issuer can move the tokens out of ${w}.`,
        `En todos${all ? "" : " esos"}, el emisor puede sacarlos ${w}.`,
        `Em todos${all ? "" : " esses"}, o emissor pode tirá-los ${w}.`,
        `${jaAll}、発行体がトークンを${w}から移動できます。`)
      : pick(lang,
        `On ${k} of ${all ? "them" : "those"}, the issuer can move the tokens out of ${w}.`,
        `En ${k} de ${all ? "ellos" : "esos"}, el emisor puede sacarlos ${w}.`,
        `Em ${k} ${all ? "deles" : "desses"}, o emissor pode tirá-los ${w}.`,
        `${all ? "そのうち" : `読み取れた${m}種類のうち`}${k}種類は、発行体がトークンを${w}から移動できます。`);
  return `${first}${lead}${sp(lang)}${m === 1 ? one : many}`;
}

/** The line about a token a normal wallet can't buy, said next to the verdict. */
const blockedLine = (lang: Lang, s: Summary) => {
  const blocked = s.tokens.find((t) => t.why === "approval");
  if (!blocked || summaryState(s) !== "ok") return "";
  const who = shortIssuer(blocked.issuer);
  return pick(lang,
    ` The one from ${who} can't be bought with a normal wallet.`,
    ` El de ${who} no se puede comprar con una wallet normal.`,
    ` O da ${who} não pode ser comprado com uma carteira comum.`,
    `${who}のトークンは通常のウォレットでは購入できません。`);
};

/** A short text for a chat group: what the check found, then the link. */
export function chatText(lang: Lang, s: Summary): string {
  const extra = blockedLine(lang, s);
  const verdict = verdictText(lang, s);
  return pick(lang,
    `I checked ${s.name} on Solana before buying. ${verdict}${extra} Checked on Tadashi; not investment advice.`,
    `Revisé ${s.name} en Solana antes de comprar. ${verdict}${extra} Revisado con Tadashi; no es consejo de inversión.`,
    `Verifiquei ${s.name} na Solana antes de comprar. ${verdict}${extra} Verificado com o Tadashi; não é recomendação de investimento.`,
    `購入前にSolana上の${s.name}を確認しました。${verdict}${extra}Tadashiで確認済みです。投資助言ではありません。`);
}

/** Tadashi's and PerkOS on Solana's accounts on X, named in every post made from the app. */
export const X_HANDLES = { product: "@PerkOS_Tadashi", hub: "@PerkOS_Solana" } as const;
/** X counts any link as 23 characters; the post is the text, a space and the link. */
export const X_LIMIT = 280;
const X_LINK = 23;

/**
 * The length X gives a text (twitter-text v3 weighting): Latin script, punctuation and the like weigh 1 per character;
 * anything else (Japanese, Chinese, Korean, emoji) weighs 2. For English, Spanish and Portuguese it equals text.length.
 */
export function xLength(text: string): number {
  let n = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    n += c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247) ? 1 : 2;
  }
  return n;
}

/**
 * The post for X: what the check found, who checked it, and the disclaimer, always inside X's limit with the link.
 * When the full text is too long it drops, in order, the opening line, then the blocked-token line.
 */
export function xText(lang: Lang, s: Summary): string {
  const extra = blockedLine(lang, s);
  const open = pick(lang,
    `I checked ${s.name} on Solana before buying. `,
    `Revisé ${s.name} en Solana antes de comprar. `,
    `Verifiquei ${s.name} na Solana antes de comprar. `,
    `購入前にSolana上の${s.name}を確認しました。`);
  // Japanese keeps a space around each handle so X links it.
  const tail = pick(lang,
    ` Checked with ${X_HANDLES.product} by ${X_HANDLES.hub}. Not investment advice.`,
    ` Revisado con ${X_HANDLES.product} de ${X_HANDLES.hub}. No es consejo de inversión.`,
    ` Verificado com ${X_HANDLES.product} da ${X_HANDLES.hub}. Não é recomendação de investimento.`,
    ` ${X_HANDLES.hub} の ${X_HANDLES.product} で確認しました。投資助言ではありません。`);
  const verdict = verdictText(lang, s);
  const fits = (t: string) => xLength(t) + 1 + X_LINK <= X_LIMIT;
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
