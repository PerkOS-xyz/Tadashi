import { connection } from "next/server";
import { ownHeaders, ownPagesOnly } from "@/lib/access/own-pages";
import { getTokenBoard } from "@/lib/token-board";

/** Every stock token on Solana (one row per version), for the Expert screener. Public data only. */
export async function GET(req: Request) {
  await connection();
  const other = ownPagesOnly(req, "/api/v1/tokens");
  if (other) return other;
  try {
    return Response.json(await getTokenBoard(new Date()), { headers: ownHeaders(req, "public, max-age=30, s-maxage=30") });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
