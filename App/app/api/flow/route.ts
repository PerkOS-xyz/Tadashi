import { connection } from "next/server";
import { getOrderFlow } from "@/lib/order-flow";

/** Real recent trades of stock tokens on Solana, for the live order-flow strip. */
export async function GET() {
  await connection();
  try {
    return Response.json({ trades: await getOrderFlow() }, { headers: { "cache-control": "public, max-age=60, s-maxage=60, stale-while-revalidate=120" } });
  } catch (err) {
    return Response.json({ error: (err as Error).message, trades: [] }, { status: 502 });
  }
}
