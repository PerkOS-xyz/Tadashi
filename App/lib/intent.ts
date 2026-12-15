// Free text → what to check. "check NVDA $500", "¿cuánto me cuesta Tesla con 200?", "nvidia 5k".
// Pure and dependency-free: used by the partner API (the X bot) and, later, the command palette.

import { MAX_AMOUNT as MAX, MIN_AMOUNT as MIN } from "@/lib/core/inputs";
import type { Lang } from "@/lib/i18n";

export const DEFAULT_AMOUNT = 500;

/** Names people use for each tracked stock, in English and Spanish. Longest first so "s&p 500" wins over "500". */
const ALIASES: [string, string][] = [
  ["s&p 500", "SPY"], ["s&p500", "SPY"], ["sp500", "SPY"], ["sp 500", "SPY"], ["spdr", "SPY"],
  ["microstrategy", "MSTR"], ["strategy", "MSTR"],
  ["robinhood", "HOOD"],
  ["coinbase", "COIN"],
  ["alphabet", "GOOGL"], ["google", "GOOGL"],
  ["facebook", "META"],
  ["nvidia", "NVDA"],
  ["amazon", "AMZN"], ["amazón", "AMZN"],
  ["tesla", "TSLA"],
  ["apple", "AAPL"],
  // Japanese names, as speech-to-text writes them.
  ["マイクロストラテジー", "MSTR"], ["ストラテジー", "MSTR"], ["ロビンフッド", "HOOD"], ["コインベース", "COIN"],
  ["アルファベット", "GOOGL"], ["グーグル", "GOOGL"], ["フェイスブック", "META"], ["メタ", "META"],
  ["エヌビディア", "NVDA"], ["アマゾン", "AMZN"], ["テスラ", "TSLA"], ["アップル", "AAPL"],
];
const TICKERS = ["NVDA", "TSLA", "AAPL", "SPY", "COIN", "MSTR", "GOOGL", "GOOG", "AMZN", "META", "HOOD"];
const CANON: Record<string, string> = { GOOG: "GOOGL" };
/** Token suffixes people paste: NVDAx, NVDAon, wNVDAx. */
const SUFFIX = /^(?:W)?([A-Z]{1,5})(?:X|ON)$/;

/** Words that look like tickers but are not (commands, currency, filler), in both languages. */
const NOT_TICKERS = new Set(["CHECK", "USD", "USDC", "THE", "FOR", "CON", "COMO", "CUANTO", "CUESTA", "ME", "MI", "DE", "LA", "EL", "AND", "WITH", "HOW", "MUCH", "IS", "A", "I", "NFA", "X", "PRICE", "PRECIO", "REVISA", "REVISAR", "TADASHI", "AUN", "PERKOS"]);

export type IntentError = "no-stock" | "unknown-stock";
/** Words after which the next word is the stock the person means. */
const COMMAND_VERBS = new Set(["CHECK", "REVISA", "REVISAR", "PRICE", "PRECIO"]);

export interface Intent<L extends Lang = Lang> {
  ticker: string;
  amount: number;
  amountDefaulted: boolean;
  amountClamped: boolean;
  lang: L;
}

/** Japanese if it has kana or kanji; Portuguese or Spanish if their own letters or words say so; English otherwise. */
export function guessLang(text: string): Lang {
  if (/[\u3040-\u30ff\u4e00-\u9faf]/.test(text)) return "ja";
  if (/[ãõç]|\b(quanto|custa|verifique|verificar|voc[eê]|n[aã]o|a[cç][oõ]es|a[cç][aã]o|minha|carteira|reais)\b/i.test(text)) return "pt";
  if (/[¿¡ñ]|\b(cu[aá]nto|cuesta|con|d[oó]lares|revisa|qu[eé]|comprar|acci[oó]n|mi|billetera)\b/i.test(text)) return "es";
  return "en";
}

function parseAmount(text: string): number | null {
  // "$5,000", "$5.000", "5k", "500 usd", "200 dólares", "con 200", "for 200"
  const m =
    text.match(/\$\s*([\d.,]+)\s*(k|mil)?/i) ??
    text.match(/([\d.,]+)\s*(k|mil)?\s*(?:usd|usdc|d[oó]lares|dollars|bucks)\b/i) ??
    text.match(/([\d.,]+)\s*(k|mil)?\s*ドル/) ??
    text.match(/\b(?:con|for|with|por|de)\s+([\d.,]+)\s*(k|mil)?\b/i) ??
    text.match(/(?:^|\s)([\d.,]+)\s*(k|mil)?(?:\s|$|[?!.])/i);
  if (!m) return null;
  let digits = m[1];
  // A dot or comma followed by exactly three digits is a thousands separator ("5.000", "5,000").
  if (/^\d{1,3}([.,]\d{3})+$/.test(digits)) digits = digits.replace(/[.,]/g, "");
  else digits = digits.replace(",", ".");
  let n = Number(digits);
  if (!Number.isFinite(n)) return null;
  if (m[2]) n *= 1000;
  return n;
}

/**
 * Parses a free-text check request. Returns the intent, or why it could not.
 * The guess from the text is English or Spanish; Portuguese and Japanese come only as a hint from the caller.
 */
export function parseIntent<L extends Lang = Lang>(
  input: string,
  langHint?: L,
): { ok: true; intent: Intent<L | Lang> } | { ok: false; error: IntentError; hint: string; covered?: string[] } {
  const lang: L | Lang = langHint ?? guessLang(input);
  let rest = ` ${input.toLowerCase()} `;
  let ticker: string | null = null;

  for (const [alias, tk] of ALIASES) {
    const i = rest.indexOf(alias);
    if (i >= 0) {
      ticker = tk;
      rest = rest.slice(0, i) + " " + rest.slice(i + alias.length);
      break;
    }
  }
  if (!ticker) {
    // $NVDA cashtags, bare tickers, and token symbols like NVDAx / NVDAon.
    const words = input.match(/\$?[A-Za-z]{1,12}/g) ?? [];
    let unknown: string | null = null;
    let prev = "";
    for (const raw of words) {
      const w = raw.replace("$", "");
      const up = w.toUpperCase();
      if (NOT_TICKERS.has(up)) {
        prev = up;
        continue;
      }
      const base = TICKERS.includes(up) ? up : (SUFFIX.exec(up)?.[1] ?? null);
      if (base && TICKERS.includes(base)) {
        ticker = CANON[base] ?? base;
        rest = rest.replace(w.toLowerCase(), " ");
        break;
      }
      // An all-caps word or a cashtag that we don't track: say so instead of guessing.
      // A cashtag, an all-caps word, or the word right after "check" / "revisa" that we don't track:
      // say so instead of guessing.
      const afterVerb = COMMAND_VERBS.has(prev) && w.length >= 2;
      if (!unknown && (raw.startsWith("$") || (w === up && w.length >= 2 && w.length <= 7) || afterVerb)) unknown = up;
      prev = up;
    }
    if (!ticker) {
      const covered = ["NVDA", "TSLA", "AAPL", "SPY", "COIN", "MSTR", "GOOGL", "AMZN", "META", "HOOD"];
      if (unknown) {
        return {
          ok: false,
          error: "unknown-stock",
          hint: lang === "es" ? `No conozco ${unknown}. Prueba NVDA, TSLA o AAPL.`
            : lang === "pt" ? `Não conheço ${unknown}. Tente NVDA, TSLA ou AAPL.`
            : lang === "ja" ? `${unknown}にはまだ対応していません。NVDA、TSLA、AAPLなどをお試しください。`
            : `I don't know ${unknown}. Try NVDA, TSLA or AAPL.`,
          covered,
        };
      }
      const hint = lang === "es" ? 'Nombra una acción, por ejemplo "check NVDA $500".'
        : lang === "pt" ? 'Diga o nome de uma ação, por exemplo "check NVDA $500".'
        : lang === "ja" ? '銘柄名を入れてください。例：「check NVDA $500」'
        : 'Name a stock, e.g. "check NVDA $500".';
      return { ok: false, error: "no-stock", hint };
    }
  }

  const raw = parseAmount(rest);
  const amountDefaulted = raw == null;
  const wanted = raw ?? DEFAULT_AMOUNT;
  const amount = Math.round(Math.min(MAX, Math.max(MIN, wanted)));
  return { ok: true, intent: { ticker, amount, amountDefaulted, amountClamped: !amountDefaulted && amount !== wanted, lang } };
}
