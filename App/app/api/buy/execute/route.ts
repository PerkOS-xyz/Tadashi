import { connection } from "next/server";
import { swapExecute } from "@/lib/adapters/jupiter";
import { buyBlocked, countryOf } from "@/lib/geo";
import { within } from "@/lib/rate";

/** Lands a buy the user's wallet has signed: Jupiter (Swap V2) sends it and reports the result. */
export async function POST(req: Request) {
  await connection();
  if (buyBlocked(countryOf(req.headers))) return Response.json({ error: "country-blocked" }, { status: 403 });
  if (!(await within(req, "buy-execute", 12))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  const input = (await req.json().catch(() => null)) as { signedTx?: string; requestId?: string } | null;
  const signedTx = String(input?.signedTx ?? "");
  const requestId = String(input?.requestId ?? "");
  if (!/^[A-Za-z0-9+/=]{100,4000}$/.test(signedTx) || !/^[0-9a-f-]{20,60}$/i.test(requestId)) return Response.json({ error: "invalid input" }, { status: 400 });
  const r = await swapExecute(signedTx, requestId).catch(() => null);
  if (!r) return Response.json({ error: "execute-failed" }, { status: 502 });
  if (r.status !== "Success" || !r.signature) return Response.json({ error: r.error ?? "failed", signature: r.signature ?? null }, { status: 409 });
  return Response.json({ signature: r.signature });
}
