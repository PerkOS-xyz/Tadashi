import { connection } from "next/server";
import { coingecko } from "@/lib/adapters/coingecko";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { getStockSnapshot, ownSnapshot } from "@/lib/snapshot";

/** A stock's tokens and the close reference: CoinGecko first, Tadashi's own prices and close when it can't answer. */
export async function GET(_req: Request, ctx: RouteContext<"/api/stock/[id]">) {
  await connection();
  const { id } = await ctx.params;
  const now = new Date();
  const stock = SOLANA_STOCKS.find((s) => s.rwaId === id);
  try {
    return Response.json(await getStockSnapshot(coingecko, id, now));
  } catch (err) {
    if (stock) {
      const own = await ownSnapshot(stock, now).catch(() => null);
      if (own) return Response.json(own);
    }
    return Response.json({ error: stock ? "prices unavailable" : (err as Error).message }, { status: 502 });
  }
}
