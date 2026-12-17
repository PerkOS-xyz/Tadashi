import { connection } from "next/server";
import { answer } from "@/lib/aun/answer";
import { claudeAnswer, claudeConfigured, type Turn } from "@/lib/aun/brain-claude";
import { isSolanaAddress } from "@/lib/holdings";
import { isLang } from "@/lib/i18n";
import { within } from "@/lib/rate";
import { overBudget, sessionWallet, signInNeeded, withinBudget } from "@/lib/aun/session";

/**
 * Ask Aun (signed-in wallets only): { text, lang, ticker?, amount?, history? } → { text, go }. The words come from speech recognition or
 * the keyboard; the answer is built from Tadashi's reads, never invented. Aun never buys or signs.
 */
export async function POST(req: Request) {
  await connection();
  if (!(await within(req, "aun", 20))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  // Only for a wallet signed in to Aun (one signature, 7 days); its own hourly budget on top.
  const wallet = sessionWallet(req);
  if (!wallet) return signInNeeded();
  // New wallets cost nothing to make: what one address can use in a day stays well under the day's budget for everyone.
  if (!(await within(req, "aun-day", 80, 86_400))) return overBudget();
  if (!(await withinBudget(wallet, "ask", 60))) return overBudget();
  const input = (await req.json().catch(() => null)) as { text?: unknown; lang?: unknown; ticker?: unknown; amount?: unknown; owner?: unknown; history?: unknown } | null;
  const text = typeof input?.text === "string" ? input.text.slice(0, 300) : "";
  const lang = typeof input?.lang === "string" && isLang(input.lang) ? input.lang : "en";
  const ticker = typeof input?.ticker === "string" && /^[A-Z]{1,6}$/.test(input.ticker) ? input.ticker : null;
  const amount = typeof input?.amount === "number" && input.amount >= 1 && input.amount <= 100_000 ? Math.round(input.amount) : null;
  // The signed-in wallet is "my wallet"; a remembered one from this browser only if none is signed (never happens now).
  const owner = wallet ?? (typeof input?.owner === "string" && isSolanaAddress(input.owner) ? input.owner : null);
  const history: Turn[] = Array.isArray(input?.history)
    ? input.history.filter((t): t is Turn => typeof t === "object" && t !== null && (t.who === "you" || t.who === "aun") && typeof t.text === "string").slice(-6)
    : [];
  const now = new Date();
  // Claude understands free questions when its key is set; the rules answer otherwise, or if Claude fails.
  const r = claudeConfigured()
    ? await claudeAnswer({ text, lang, ticker, amount, owner, history, now }).catch(() => answer({ text, lang, ticker, amount, owner, now }))
    : await answer({ text, lang, ticker, amount, owner, now });
  return Response.json(r, { headers: { "cache-control": "no-store" } });
}
