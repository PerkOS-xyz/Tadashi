// What a person asked Aun, from the words they said or typed, in English, Spanish, Portuguese or Japanese.
// Rules, not a language model: every answer comes from Tadashi's own reads, so Aun never makes a fact up.
// Pure. lib/aun/answer.ts turns the question into an answer.
import { parseIntent } from "@/lib/intent";
import type { Lang } from "@/lib/i18n";

export type AunAsk =
  | "check" // check a stock at an amount
  | "cant-buy" // which one can't I buy
  | "issuer" // what can the issuer do
  | "price" // what am I paying
  | "keys" // who holds the issuer's keys
  | "changes" // did any rule change
  | "wallet" // what do I hold
  | "sell" // can I sell
  | "buy" // buy it for me (Aun never does)
  | "help"; // anything else

export interface Understood { ask: AunAsk; ticker: string | null; amount: number | null }

// Each question in the four languages. Order matters: the first that matches wins.
const RULES: [AunAsk, RegExp][] = [
  ["buy", /\b(buy (it|this|that|for me)|purchase|c[oó]mpr(a|alo|amelo|ar por m[ií])|compre (pra|para) mim|comprar pra mim)\b|買って|購入して/i],
  ["cant-buy", /(can'?t|cannot|not) (i )?buy|which.*(can'?t|cannot)|blocked|no (se )?puedo comprar|no se puede comprar|cu[aá]l no|n[aã]o (posso|d[aá] para) comprar|qual n[aã]o|買えない|購入できない/i],
  ["issuer", /issuer|what can (they|it) do|emisor|emissor|qu[eé] puede hacer|o que (ele )?pode fazer|発行体/i],
  ["keys", /\bkeys?\b|multisig|who (holds|controls)|llaves?|multifirma|qui[eé]n (tiene|controla)|chaves?|multiassinatura|quem (tem|controla)|鍵|マルチシグ/i],
  ["changes", /chang|rules?|cambi|reglas?|mudan|regras?|変更|ルール/i],
  ["price", /pay|paying|cost|price|fee|pago|pagando|cuesta|cuanto|cu[aá]nto|precio|comisi[oó]n|pagar|custa|quanto|pre[cç]o|taxa|払|価格|手数料|いくら/i],
  ["sell", /\bsell\b|vend(er|o|e)|売/i],
  ["wallet", /wallet|portfolio|what do i (hold|have|own)|carteira|qu[eé] tengo|o que eu tenho|ウォレット|保有/i],
];

/** The question, and the stock and amount if the words name them ("check Nvidia at fifty dollars"). */
export function understand(text: string, lang: Lang): Understood {
  const t = text.trim();
  const parsed = t ? parseIntent(numbersInWords(t), lang) : null;
  const ticker = parsed?.ok ? parsed.intent.ticker : null;
  const amount = parsed?.ok && !parsed.intent.amountDefaulted ? parsed.intent.amount : null;
  for (const [ask, re] of RULES) if (re.test(t)) return { ask, ticker, amount };
  if (ticker) return { ask: "check", ticker, amount };
  return { ask: "help", ticker: null, amount: null };
}

// Speech-to-text often writes amounts as words: "fifty dollars", "cincuenta dólares", "quinientos".
const WORDS: [RegExp, string][] = [
  [/\b(five thousand|cinco mil)\b/gi, "5000"],
  [/\b(one thousand|a thousand|mil)\b/gi, "1000"],
  [/\b(five hundred|quinientos|quinhentos)\b/gi, "500"],
  [/\b(two hundred|doscientos|duzentos)\b/gi, "200"],
  [/\b(one hundred|a hundred|cien|ciento|cem)\b/gi, "100"],
  [/\b(fifty|cincuenta|cinquenta)\b/gi, "50"],
  [/\b(twenty|veinte|vinte)\b/gi, "20"],
  [/\b(ten|diez|dez)\b/gi, "10"],
  [/五千/g, "5000"], [/千/g, "1000"], [/五百/g, "500"], [/百/g, "100"], [/五十/g, "50"],
];
function numbersInWords(t: string): string {
  let s = t;
  for (const [re, n] of WORDS) s = s.replace(re, n);
  // "50 dollars" / "50ドル" → "$50" so the amount is read as dollars.
  return s.replace(/(\d[\d.,]*)\s*(dollars?|d[oó]lares|ドル)/gi, "$$$1").replace(/\bat \$/i, "$");
}
