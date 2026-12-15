import { connection } from "next/server";
import { cronAuthorized } from "@/lib/cron-auth";
import { notifyChanges } from "@/lib/api/webhooks";
import { runMintWatch } from "@/lib/mint-watch-store";
import { redisConfigured } from "@/lib/stores/redis";

/** Every hour: read the 36 stock tokens fresh and record what changed in their rules (lib/mint-watch.ts). */
export async function GET(req: Request) {
  await connection();
  if (!cronAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!redisConfigured()) return Response.json({ error: "no store" }, { status: 503 });
  try {
    const now = new Date();
    const r = await runMintWatch(now);
    // Paid API keys with a webhook hear about changes right away.
    const hooks = await notifyChanges(r.changes, now).catch(() => ({ sent: 0, skipped: 0 }));
    return Response.json({ at: r.at, read: r.read, unread: r.unread, baseline: r.baseline, changes: r.changes.length, webhooks: hooks });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
