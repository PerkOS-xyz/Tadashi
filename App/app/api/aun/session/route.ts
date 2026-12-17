import { connection } from "next/server";
import { cookieHeader, sessionValue, sessionWallet, verifySignIn } from "@/lib/aun/session";
import { within } from "@/lib/rate";
import { kv, redisConfigured } from "@/lib/stores/redis";
import { signedOnce } from "@/lib/wallet-message";

/** Which wallet is signed in to Aun in this browser (null if none). */
export async function GET(req: Request) {
  await connection();
  return Response.json({ wallet: sessionWallet(req) }, { headers: { "cache-control": "no-store" } });
}

/** Sign in: { address, message, signature (base64) } signed by the wallet → a 7-day cookie. */
export async function POST(req: Request) {
  await connection();
  if (!(await within(req, "aun-session", 10))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  const input = (await req.json().catch(() => null)) as { address?: unknown; message?: unknown; signature?: unknown } | null;
  const address = typeof input?.address === "string" ? input.address : "";
  const message = typeof input?.message === "string" ? input.message.slice(0, 400) : "";
  const signature = typeof input?.signature === "string" ? input.signature.slice(0, 200) : "";
  if (!verifySignIn(address, message, signature)) return Response.json({ error: "bad-signature" }, { status: 401 });
  // A signature signs in once: someone who saw it can't repeat it.
  if (redisConfigured() && !(await kv.setNx(`tadashi:aunsig:${signedOnce(address, message)}`, "1", 660).catch(() => true))) return Response.json({ error: "bad-signature" }, { status: 401 });
  const value = sessionValue(address);
  if (!value) return Response.json({ error: "sessions-off" }, { status: 503 });
  return Response.json({ wallet: address }, { headers: { "set-cookie": cookieHeader(value), "cache-control": "no-store" } });
}

/** Sign out (also when the wallet is disconnected). */
export async function DELETE() {
  await connection();
  return Response.json({ wallet: null }, { headers: { "set-cookie": cookieHeader("", 0), "cache-control": "no-store" } });
}
