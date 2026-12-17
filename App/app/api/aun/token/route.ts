import { connection } from "next/server";
import { elevenConfigured, scribeToken } from "@/lib/aun/eleven";
import { within } from "@/lib/rate";
import { overBudget, sessionWallet, signInNeeded, withinBudget } from "@/lib/aun/session";

/** A single-use token so this browser can stream its microphone to ElevenLabs Scribe for one question. */
export async function POST(req: Request) {
  await connection();
  if (!elevenConfigured()) return Response.json({ error: "voice-off" }, { status: 503 });
  if (!(await within(req, "aun-token", 12))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  const wallet = sessionWallet(req);
  if (!wallet) return signInNeeded();
  // New wallets cost nothing to make: one address has its own ceiling for the day, on top of the budget everyone shares (lib/meter.ts).
  if (!(await within(req, "aun-token-day", 40, 86_400))) return overBudget();
  if (!(await withinBudget(wallet, "ear", 60))) return overBudget();
  const token = await scribeToken();
  return token ? Response.json({ token }, { headers: { "cache-control": "no-store" } }) : Response.json({ error: "ElevenLabs didn't answer" }, { status: 502 });
}
