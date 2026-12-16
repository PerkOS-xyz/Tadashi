import { connection } from "next/server";
import { isSolanaAddress } from "@/lib/holdings";
import { isLang } from "@/lib/i18n";
import { parseFollowed } from "@/lib/follow";
import { ration, within } from "@/lib/rate";
import { weeklyText } from "@/lib/weekly";
import { weeklySummary } from "@/lib/weekly-read";

/** The weekly summary for a wallet and/or up to three followed stocks: ?lang=&owner=&tickers=NVDA,TSLA. Public data only. */
export async function GET(req: Request) {
  await connection();
  const q = new URL(req.url).searchParams;
  const lang = isLang(q.get("lang") ?? "") ? (q.get("lang") as "en") : "en";
  const owner = q.get("owner");
  if (owner && !isSolanaAddress(owner)) return Response.json({ error: "invalid address" }, { status: 400 });
  const tickers = parseFollowed(JSON.stringify((q.get("tickers") ?? "").split(",").filter(Boolean)));
  if (!owner && !tickers.length) return Response.json({ error: "nothing to summarize" }, { status: 400 });
  if (!(await within(req, "weekly", 10))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  if (owner && !(await ration("wallet-reads", 120))) return Response.json({ error: "busy, try again in a minute" }, { status: 503 });
  const w = await weeklySummary({ lang, owner, tickers, now: new Date() });
  return Response.json({ title: w.title, lines: w.lines, text: weeklyText(w, lang), followed: w.followed }, { headers: { "cache-control": "private, no-store" } });
}
