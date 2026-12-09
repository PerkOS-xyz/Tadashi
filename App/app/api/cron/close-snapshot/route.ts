import { connection } from "next/server";
import { jupiter } from "@/lib/adapters/jupiter";
import { takeCloseSnapshot } from "@/lib/close-snapshot";
import { cronAuthorized } from "@/lib/cron-auth";
import { redisConfigured, redisStore } from "@/lib/stores/redis";

export async function GET(req: Request) {
  await connection();
  if (!cronAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const force = new URL(req.url).searchParams.get("force") === "1";
  try {
    const store = redisConfigured() ? redisStore : null;
    return Response.json(await takeCloseSnapshot(jupiter, store, new Date(), force));
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
