import { connection } from "next/server";
import { getHoldings, isSolanaAddress } from "@/lib/holdings";
import { ration, within } from "@/lib/rate";

/** Public data only: what an address holds is already public on Solana. */
export async function GET(req: Request) {
  await connection();
  const owner = new URL(req.url).searchParams.get("owner") ?? "";
  if (!isSolanaAddress(owner)) return Response.json({ error: "invalid address" }, { status: 400 });
  // Each address costs three reads on Solana: a limit per visitor, and one for everybody together.
  if (!(await within(req, "holdings", 30))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  if (!(await ration("wallet-reads", 120))) return Response.json({ error: "busy, try again in a minute" }, { status: 503, headers: { "retry-after": "60", "cache-control": "no-store" } });
  try {
    return Response.json(await getHoldings(owner, new Date()), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
