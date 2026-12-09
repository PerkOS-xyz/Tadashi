import { connection } from "next/server";
import { coingecko } from "@/lib/adapters/coingecko";
import { getStockSnapshot } from "@/lib/snapshot";

export async function GET(_req: Request, ctx: RouteContext<"/api/stock/[id]">) {
  await connection();
  const { id } = await ctx.params;
  try {
    return Response.json(await getStockSnapshot(coingecko, id, new Date()));
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
