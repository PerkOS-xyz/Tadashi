import { connection } from "next/server";
import { getHoldings, isSolanaAddress } from "@/lib/holdings";

/** Public data only: what an address holds is already public on Solana. */
export async function GET(req: Request) {
  await connection();
  const owner = new URL(req.url).searchParams.get("owner") ?? "";
  if (!isSolanaAddress(owner)) return Response.json({ error: "invalid address" }, { status: 400 });
  try {
    return Response.json(await getHoldings(owner, new Date()), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
