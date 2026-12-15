import { connection } from "next/server";
import { claudeConfigured } from "@/lib/aun/brain-claude";
import { elevenConfigured } from "@/lib/aun/eleven";

/** Which ears, voice and brain Aun uses here: ElevenLabs and Claude when their keys are set, the browser and rules otherwise. */
export async function GET() {
  await connection();
  return Response.json({ voice: elevenConfigured() ? "elevenlabs" : "browser", brain: claudeConfigured() ? "claude" : "rules" }, { headers: { "cache-control": "no-store" } });
}
