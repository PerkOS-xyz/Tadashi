import { connection } from "next/server";
import { answer } from "@/lib/aun/answer";
import { isSolanaAddress } from "@/lib/holdings";
import { isLang } from "@/lib/i18n";
import { allow } from "@/lib/rate";

/**
 * Ask Aun: { text, lang, ticker?, amount?, owner? } → { text, go }. The words come from the browser's own speech
 * recognition or the keyboard; the answer is built from Tadashi's reads, never invented. Aun never buys or signs.
 */
export async function POST(req: Request) {
  await connection();
  if (!allow(req, "aun", 20)) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  const input = (await req.json().catch(() => null)) as { text?: unknown; lang?: unknown; ticker?: unknown; amount?: unknown; owner?: unknown } | null;
  const text = typeof input?.text === "string" ? input.text.slice(0, 300) : "";
  const lang = typeof input?.lang === "string" && isLang(input.lang) ? input.lang : "en";
  const ticker = typeof input?.ticker === "string" && /^[A-Z]{1,6}$/.test(input.ticker) ? input.ticker : null;
  const amount = typeof input?.amount === "number" && input.amount >= 1 && input.amount <= 100_000 ? Math.round(input.amount) : null;
  const owner = typeof input?.owner === "string" && isSolanaAddress(input.owner) ? input.owner : null;
  const r = await answer({ text, lang, ticker, amount, owner, now: new Date() });
  return Response.json(r, { headers: { "cache-control": "no-store" } });
}
