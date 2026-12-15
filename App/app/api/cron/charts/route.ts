import { connection } from "next/server";
import { cronAuthorized } from "@/lib/cron-auth";
import { refreshCharts } from "@/lib/chart-store";
import { redisConfigured } from "@/lib/stores/redis";

export const maxDuration = 300;

/** Every 15 minutes: refresh the kept chart history (lib/chart-store.ts), one provider call at a time. */
export async function GET(req: Request) {
  await connection();
  if (!cronAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!redisConfigured()) return Response.json({ error: "no store" }, { status: 503 });
  try {
    return Response.json(await refreshCharts());
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
