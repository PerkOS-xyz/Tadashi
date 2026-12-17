import { connection } from "next/server";
import { selfServeKey } from "@/lib/api/self-serve";
import { PLANS } from "@/lib/api/plans";
import { within, clientKey } from "@/lib/rate";
import { redisConfigured } from "@/lib/stores/redis";

const STATUS = { "bad-signature": 401, "already-used": 409, "busy": 409, "key-exists": 409, "key-disabled": 403, "daily-limit": 429 } as const;
const MESSAGES = {
  "bad-signature": "The signature doesn't match the wallet and message, or it is older than 5 minutes.",
  "already-used": "That signature was already used. Sign a new message.",
  "busy": "Another request for this wallet's key is being answered. Wait a moment and sign again.",
  "key-exists": "This wallet already has a key. Sign the replace message and send replace: true for a new one; the old one stops working.",
  "key-disabled": "This wallet's key has been switched off. Write to contact@perkos.xyz.",
  "daily-limit": "Too many new keys today from here. Try again tomorrow, or write to contact@perkos.xyz.",
} as const;
const HEADERS = { "cache-control": "no-store" };
const refuse = (status: number, code: string, message: string, extra: object = {}) => Response.json({ error: { code, message, ...extra } }, { status, headers: HEADERS });

/** A free Trial key for the wallet that signed: { address, message, signature (base64), replace? } → { key, id, plan… }. Shown once. */
export async function POST(req: Request) {
  await connection();
  if (!redisConfigured()) return refuse(503, "not-configured", "The API is not available on this server.");
  if (!(await within(req, "api-keys", 10))) return refuse(429, "rate-limited", "Too many requests. Wait a minute.");
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const str = (v: unknown, max: number) => (typeof v === "string" && v.length <= max ? v : "");
  try {
    const r = await selfServeKey({ address: str(b?.address, 44), message: str(b?.message, 400), signature: str(b?.signature, 200), replace: b?.replace === true, ip: clientKey(req) });
    if (!r.ok) return refuse(STATUS[r.code], r.code, MESSAGES[r.code], r.id ? { id: r.id } : {});
    const plan = PLANS[r.record.plan];
    return Response.json({ key: r.key, id: r.record.id, plan: plan.id, callsPerMonth: plan.perMonth, callsPerMinute: plan.perMinute, replaced: r.replaced, note: "Save the key now: Tadashi keeps only its fingerprint and can't show it again." }, { headers: HEADERS });
  } catch {
    return refuse(502, "upstream-unavailable", "The key could not be saved. Nothing was created; try again in a moment.");
  }
}
