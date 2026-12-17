import { connection } from "next/server";
import { elevenConfigured, speak } from "@/lib/aun/eleven";
import { isLang } from "@/lib/i18n";
import { within } from "@/lib/rate";
import { overBudget, sessionWallet, signInNeeded, withinBudget } from "@/lib/aun/session";

/** Aun's answer spoken: { text, lang } → streamed MP3. The text is the same one the chat shows. */
export async function POST(req: Request) {
  await connection();
  if (!elevenConfigured()) return Response.json({ error: "voice-off" }, { status: 503 });
  if (!(await within(req, "aun-speak", 20))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  const wallet = sessionWallet(req);
  if (!wallet) return signInNeeded();
  // New wallets cost nothing to make: one address has its own ceiling for the day, on top of the budget everyone shares (lib/meter.ts).
  if (!(await within(req, "aun-speak-day", 40, 86_400))) return overBudget();
  if (!(await withinBudget(wallet, "speak", 120))) return overBudget();
  const input = (await req.json().catch(() => null)) as { text?: unknown; lang?: unknown } | null;
  const text = typeof input?.text === "string" ? input.text.trim().slice(0, 700) : "";
  const lang = typeof input?.lang === "string" && isLang(input.lang) ? input.lang : "en";
  if (!text) return Response.json({ error: "no text" }, { status: 400 });
  const audio = await speak(text, lang);
  if (!audio) return Response.json({ error: "ElevenLabs didn't answer" }, { status: 502 });
  return new Response(audio.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}
