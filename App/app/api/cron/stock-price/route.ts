import { connection } from "next/server";
import { cronAuthorized } from "@/lib/cron-auth";
import { refreshStockPrices } from "@/lib/stock-price/store";
import { redisConfigured } from "@/lib/stores/redis";

/** Every minute on weekdays: the real stock prices while the US exchange is open (lib/stock-price/store.ts). */
export async function GET(req: Request) {
  await connection();
  if (!cronAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!redisConfigured()) return Response.json({ error: "no store" }, { status: 503 });
  try {
    return Response.json(await refreshStockPrices(new Date()));
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
