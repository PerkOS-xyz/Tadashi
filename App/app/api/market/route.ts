import { connection } from "next/server";
import { getBoard } from "@/lib/market-board";

/** The market board, for pages that refresh themselves. Public data only. */
export async function GET() {
  await connection();
  try {
    return Response.json(await getBoard(new Date()), { headers: { "cache-control": "public, max-age=15, s-maxage=15" } });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
