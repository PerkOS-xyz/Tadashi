import { connection } from "next/server";
import { ownPagesOnly } from "@/lib/access/own-pages";
import { coingecko } from "@/lib/adapters/coingecko";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { getStockSnapshot, ownSnapshot } from "@/lib/snapshot";

/** A stock's tokens and the close reference: CoinGecko first, Tadashi's own prices and close when it can't answer. */
export async function GET(req: Request, ctx: RouteContext<"/api/stock/[id]">) {
  await connection();
  const { id } = await ctx.params;
  const now = new Date();
  const stock = SOLANA_STOCKS.find((s) => s.rwaId === id);
  // Only the stocks Tadashi covers: any other id would spend a data credit on something no page shows.
  if (!stock) return Response.json({ error: "not covered" }, { status: 404, headers: { "cache-control": "public, max-age=3600, s-maxage=3600" } });
  const other = ownPagesOnly(req, `/api/v1/check?ticker=${stock.ticker}&amount=500`);
  if (other) return other;
  try {
    return Response.json(await getStockSnapshot(coingecko, id, now));
  } catch {
    const own = await ownSnapshot(stock, now).catch(() => null);
    return own ? Response.json(own) : Response.json({ error: "prices unavailable" }, { status: 502 });
  }
}
