import { connection } from "next/server";
import { runHealth } from "@/lib/health";
import { kv } from "@/lib/stores/redis";

/**
 * Status of each dependency: ok | warn | down, with a short code. 503 when something is down.
 * Reused for 60 seconds so calling it often never adds load on CoinGecko, Jupiter or the RPC. ?fresh=1 skips that (still limited).
 */
export async function GET(req: Request) {
  await connection();
  const fresh = new URL(req.url).searchParams.get("fresh") === "1";
  let body: Awaited<ReturnType<typeof runHealth>> | null = null;
  const cached = await kv.get("tadashi:health:last").catch(() => null);
  if (cached && !fresh) body = JSON.parse(cached);
  if (!body && fresh) {
    const minute = Math.floor(Date.now() / 60_000);
    if ((await kv.incr(`tadashi:health:fresh:${minute}`, 120).catch(() => 0)) > 6 && cached) body = JSON.parse(cached);
  }
  if (!body) {
    body = await runHealth();
    await kv.set("tadashi:health:last", JSON.stringify(body), 60).catch(() => {});
  }
  return Response.json(body, { status: body.status === "down" ? 503 : 200, headers: { "cache-control": "no-store" } });
}
