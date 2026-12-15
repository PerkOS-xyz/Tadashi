import { connection } from "next/server";
import { cronAuthorized } from "@/lib/cron-auth";
import { activeSubs, saveSub, sendMessage, telegramConfigured } from "@/lib/telegram";
import { weeklyText } from "@/lib/weekly";
import { weeklySummary } from "@/lib/weekly-read";

/** Mondays before the US market opens: each Telegram subscriber gets the weekly summary, and their watched mints are refreshed. */
export async function GET(req: Request) {
  await connection();
  if (!cronAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!telegramConfigured()) return Response.json({ sent: 0, off: true });
  const now = new Date();
  let sent = 0, failed = 0;
  for (const sub of await activeSubs()) {
    const w = await weeklySummary({ lang: sub.lang, owner: sub.owner, tickers: sub.tickers, now }).catch(() => null);
    if (!w || !sub.chatId) { failed++; continue; }
    if (await sendMessage(sub.chatId, weeklyText(w, sub.lang))) sent++; else failed++;
    await saveSub({ ...sub, mints: w.mints });
  }
  return Response.json({ at: now.toISOString(), sent, failed });
}
