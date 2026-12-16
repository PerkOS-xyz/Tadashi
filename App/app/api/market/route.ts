import { connection } from "next/server";
import { ownHeaders, ownPagesOnly } from "@/lib/access/own-pages";
import { getBoard } from "@/lib/market-board";

/** The market board, for pages that refresh themselves. Public data only. */
export async function GET(req: Request) {
  await connection();
  const other = ownPagesOnly(req, "/api/v1/tokens");
  if (other) return other;
  try {
    return Response.json(await getBoard(new Date()), { headers: ownHeaders(req, "public, max-age=15, s-maxage=15") });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
