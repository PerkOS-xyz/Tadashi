import { connection } from "next/server";
import { parseFollowed } from "@/lib/follow";
import { isSolanaAddress } from "@/lib/holdings";
import { isLang } from "@/lib/i18n";
import { ration, within } from "@/lib/rate";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { botLink, newSubId, saveSub, telegramConfigured } from "@/lib/telegram";
import { getHoldings } from "@/lib/holdings";

/** GET: are Telegram alerts on? POST { lang, tickers, owner? }: a one-day link that opens the bot and links the chat. */
export async function GET() {
  await connection();
  return Response.json({ telegram: telegramConfigured() });
}

export async function POST(req: Request) {
  await connection();
  if (!telegramConfigured()) return Response.json({ error: "alerts-off" }, { status: 503 });
  if (!(await within(req, "alerts", 5))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  const input = (await req.json().catch(() => null)) as { lang?: string; tickers?: unknown; owner?: unknown } | null;
  const lang = isLang(input?.lang ?? "") ? (input!.lang as "en") : "en";
  const tickers = parseFollowed(JSON.stringify(Array.isArray(input?.tickers) ? input.tickers : []));
  const owner = typeof input?.owner === "string" && isSolanaAddress(input.owner) ? input.owner : null;
  if (!tickers.length && !owner) return Response.json({ error: "nothing to watch" }, { status: 400 });
  if (owner && !(await ration("wallet-reads", 120))) return Response.json({ error: "busy, try again in a minute" }, { status: 503, headers: { "retry-after": "60" } });
  const held = owner ? ((await getHoldings(owner, new Date()).catch(() => null))?.holdings ?? []).map((h) => h.mint) : [];
  const mints = [...new Set([...SOLANA_STOCKS.filter((s) => tickers.includes(s.ticker)).flatMap((s) => s.versions.map((v) => v.mint)), ...held])];
  const id = newSubId();
  await saveSub({ id, lang, tickers, owner, mints, chatId: null, createdAt: new Date().toISOString() });
  return Response.json({ link: botLink(id) }, { headers: { "cache-control": "no-store" } });
}
