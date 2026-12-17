import { createHash } from "node:crypto";
import { connection } from "next/server";
import { isFunnelEvent } from "@/lib/funnel";
import { countFunnel } from "@/lib/partner";
import { addressSalt } from "@/lib/rate";
import { kv } from "@/lib/stores/redis";

const PER_MINUTE = 60;

/** One step of a visit (lib/funnel.ts): { e, src }. Counted per day; nothing about the visitor is kept. */
export async function POST(req: Request) {
  await connection();
  const body = await req.json().catch(() => null);
  const e = body?.e;
  const src = typeof body?.src === "string" && /^[a-z0-9_-]{1,20}$/.test(body.src) ? body.src : "direct";
  if (!isFunnelEvent(e)) return new Response(null, { status: 400 });
  // Rate limit by a short-lived hash of the address, so one browser cannot inflate the counts. The hash expires in 2 minutes.
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const who = createHash("sha256").update(`${ip}:${addressSalt()}`).digest("hex").slice(0, 16);
  const minute = Math.floor(Date.now() / 60_000);
  const n = await kv.incr(`tadashi:ev:rl:${who}:${minute}`, 120).catch(() => 0);
  if (n > PER_MINUTE) return new Response(null, { status: 429 });
  await countFunnel(e, src);
  return new Response(null, { status: 204 });
}
