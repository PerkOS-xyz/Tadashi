import { connection } from "next/server";
import { getTokenBoard } from "@/lib/token-board";

/** Every stock token on Solana (one row per version), for the Expert screener. Public data only. */
export async function GET() {
  await connection();
  try {
    return Response.json(await getTokenBoard(new Date()), { headers: { "cache-control": "public, max-age=30, s-maxage=30" } });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
