import { connection } from "next/server";
import { cronAuthorized } from "@/lib/cron-auth";
import { jupiter } from "@/lib/adapters/jupiter";
import { refreshCharts } from "@/lib/chart-store";
import { recordOwnPrices } from "@/lib/own-history";
import { redisConfigured } from "@/lib/stores/redis";
import { refreshTrades } from "@/lib/trade-store";

export const maxDuration = 300;

const BUDGET_MS = 200_000;

/**
 * Every 15 minutes: one sample of Tadashi's own price history (lib/own-history.ts), then the kept charts
 * (lib/chart-store.ts) and, with the time left, the recent trades (lib/trade-store.ts), one provider call at a time.
 */
export async function GET(req: Request) {
  await connection();
  if (!cronAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!redisConfigured()) return Response.json({ error: "no store" }, { status: 503 });
  const start = Date.now();
  // First, and on its own: a chart provider that fails must not cost Tadashi its own sample.
  const own = await recordOwnPrices(jupiter).catch((e: Error) => e.message);
  try {
    const charts = await refreshCharts(BUDGET_MS);
    const trades = charts.limited ? null : await refreshTrades(BUDGET_MS - (Date.now() - start));
    return Response.json({ own, ...charts, trades });
  } catch (err) {
    return Response.json({ own, error: (err as Error).message }, { status: 502 });
  }
}
