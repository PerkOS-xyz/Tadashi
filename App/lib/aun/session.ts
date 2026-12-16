import "server-only";
// Aun is for people with a connected wallet. The wallet signs a short message once (no transaction, nothing moves);
// the server checks the signature and sets a cookie for 7 days. Without it, Aun's routes answer 401, so ElevenLabs and
// Claude are never spent on anonymous calls.
import { createHmac, timingSafeEqual } from "node:crypto";
import { ed25519 } from "@noble/curves/ed25519.js";
import { PublicKey } from "@solana/web3.js";
import { isSolanaAddress } from "@/lib/holdings";
import { kv } from "@/lib/stores/redis";
import { signInMessage } from "@/lib/aun/sign-in-message";

export const COOKIE = "aun_s";
export const SESSION_S = 7 * 86_400;
const SIGNED_WITHIN_MS = 5 * 60_000;

const secret = () => {
  const base = process.env.AUN_SESSION_SECRET || process.env.CRON_SECRET;
  return base ? createHmac("sha256", base).update("tadashi-aun-session").digest() : null;
};
const mac = (key: Buffer, body: string) => createHmac("sha256", key).update(body).digest("base64url");


/** Checks a signed sign-in message: right wallet, recent, valid ed25519 signature. */
export function verifySignIn(address: string, message: string, signatureB64: string, now = Date.now()): boolean {
  if (!isSolanaAddress(address)) return false;
  const time = /\nTime: (.+)$/.exec(message)?.[1];
  if (!time || message !== signInMessage(address, time)) return false;
  const at = Date.parse(time);
  if (!Number.isFinite(at) || Math.abs(now - at) > SIGNED_WITHIN_MS) return false;
  try {
    const sig = Uint8Array.from(Buffer.from(signatureB64, "base64"));
    return sig.length === 64 && ed25519.verify(sig, new TextEncoder().encode(message), new PublicKey(address).toBytes());
  } catch {
    return false;
  }
}

/** The cookie value for a signed-in wallet, or null when the server has no secret to sign it with. */
export function sessionValue(address: string, now = Date.now()): string | null {
  const key = secret();
  if (!key) return null;
  const body = `${address}.${Math.floor(now / 1000) + SESSION_S}`;
  return `${body}.${mac(key, body)}`;
}

/** The wallet of a valid session cookie, or null. */
export function sessionWallet(req: Request, now = Date.now()): string | null {
  const key = secret();
  if (!key) return null;
  const raw = /(?:^|;\s*)aun_s=([^;]+)/.exec(req.headers.get("cookie") ?? "")?.[1];
  if (!raw) return null;
  const [address, exp, sig] = decodeURIComponent(raw).split(".");
  if (!address || !exp || !sig || !isSolanaAddress(address) || Number(exp) * 1000 < now) return null;
  const good = Buffer.from(mac(key, `${address}.${exp}`));
  const got = Buffer.from(sig);
  return good.length === got.length && timingSafeEqual(good, got) ? address : null;
}

export const cookieHeader = (value: string, maxAge = SESSION_S) =>
  `${COOKIE}=${encodeURIComponent(value)}; Path=/api/aun; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

/** Per-wallet budget for each hour, on top of the per-address limit. */
export async function withinBudget(wallet: string, what: "ask" | "speak" | "ear", perHour: number): Promise<boolean> {
  const hour = Math.floor(Date.now() / 3_600_000);
  const n = await kv.incr(`tadashi:aun:${what}:${wallet}:${hour}`, 3_700).catch(() => 0);
  return n <= perHour;
}

export const signInNeeded = () => Response.json({ error: "sign-in" }, { status: 401, headers: { "cache-control": "no-store" } });
export const overBudget = () => Response.json({ error: "hourly-limit" }, { status: 429, headers: { "cache-control": "no-store" } });
