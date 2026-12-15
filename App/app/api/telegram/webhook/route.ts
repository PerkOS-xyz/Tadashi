import { connection } from "next/server";
import { activeSubs, botText, dropSub, readSub, saveSub, sendMessage, telegramConfigured, webhookSecretOk } from "@/lib/telegram";

/**
 * Telegram calls this for every message to the bot (set once with scripts/telegram-setup.mjs). Only Telegram knows
 * the secret header. "/start <id>" links the chat to the subscription made on the dashboard; "/stop" ends it.
 */
export async function POST(req: Request) {
  await connection();
  if (!telegramConfigured() || !webhookSecretOk(req)) return new Response("forbidden", { status: 403 });
  const update = (await req.json().catch(() => null)) as { message?: { chat?: { id?: number }; text?: string; from?: { language_code?: string } } } | null;
  const chatId = update?.message?.chat?.id;
  const text = (update?.message?.text ?? "").trim();
  if (typeof chatId !== "number") return Response.json({ ok: true });
  const fallbackLang = (["es", "pt", "ja"] as const).find((l) => update?.message?.from?.language_code?.startsWith(l)) ?? "en";

  const start = /^\/start(?:@\w+)?\s+([a-z0-9]{16})$/.exec(text);
  if (start) {
    const sub = await readSub(start[1]);
    if (!sub) { await sendMessage(chatId, botText.unknown(fallbackLang)); return Response.json({ ok: true }); }
    // One subscription per chat: a new link replaces the old one.
    for (const old of await activeSubs()) if (old.chatId === chatId && old.id !== sub.id) await dropSub(old.id);
    await saveSub({ ...sub, chatId });
    await sendMessage(chatId, botText.linked(sub.lang));
    return Response.json({ ok: true });
  }
  if (/^\/stop/.test(text)) {
    const mine = (await activeSubs()).filter((s) => s.chatId === chatId);
    for (const s of mine) await dropSub(s.id);
    await sendMessage(chatId, botText.stopped(mine[0]?.lang ?? fallbackLang));
    return Response.json({ ok: true });
  }
  await sendMessage(chatId, botText.unknown(fallbackLang));
  return Response.json({ ok: true });
}
