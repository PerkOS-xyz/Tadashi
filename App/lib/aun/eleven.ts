import "server-only";
// ElevenLabs for Aun's ears and voice. The API key stays on the server: the browser gets a single-use token for
// Scribe realtime (it streams the microphone straight to ElevenLabs), and the server streams Aun's spoken answer.
// Off until ELEVENLABS_API_KEY is set; then the browser's own speech stays as the fallback.

import { spend } from "@/lib/meter";

const BASE = "https://api.elevenlabs.io";
export const elevenConfigured = () => Boolean(process.env.ELEVENLABS_API_KEY);
// A calm premade voice by default; ELEVENLABS_VOICE_ID picks Aun's own voice.
const VOICE = () => process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb";

/** A listening session of three minutes costs about as much as speaking this many characters. */
const EAR_AS_CHARACTERS = 200;

/** A single-use token for one realtime transcription session, capped at three minutes. */
export async function scribeToken(): Promise<string | null> {
  // The browser streams to ElevenLabs by itself, so what can be counted and stopped is this permission.
  const res = await spend("elevenlabs", "ear", EAR_AS_CHARACTERS, () => fetch(`${BASE}/v1/single-use-token/realtime_scribe?max_session_duration_seconds=180`, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "" },
    signal: AbortSignal.timeout(8000),
  })).catch(() => null);
  if (!res?.ok) return null;
  const body = (await res.json().catch(() => null)) as { token?: string } | null;
  return body?.token ?? null;
}

/** Aun's answer as streamed MP3 (Flash v2.5: low latency, the four languages). Null when ElevenLabs didn't answer. */
export async function speak(text: string, lang: string): Promise<Response | null> {
  // Over the day's budget of characters: null, and the browser's own voice speaks instead.
  const res = await spend("elevenlabs", "voice", text.length, () => fetch(`${BASE}/v1/text-to-speech/${VOICE()}/stream?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "", "content-type": "application/json" },
    body: JSON.stringify({ text, model_id: "eleven_flash_v2_5", language_code: lang, voice_settings: { stability: 0.55, similarity_boost: 0.75, speed: 1.0 } }),
    signal: AbortSignal.timeout(20000),
  })).catch(() => null);
  return res?.ok && res.body ? res : null;
}
