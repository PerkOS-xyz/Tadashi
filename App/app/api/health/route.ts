import { connection } from "next/server";
import { runHealth } from "@/lib/health";
import { ration } from "@/lib/rate";
import { putShared, shared } from "@/lib/shared-cache";
import { kv } from "@/lib/stores/redis";

const KEY = "tadashi:health:shared";
const POLICY = { fresh: 60, keep: 600, waitMs: 8000 };
const NO_STORE = { "cache-control": "no-store" };

/**
 * Status of each dependency: ok | warn | down, with a short code. 503 when something is down.
 * One reading a minute for everybody together, whoever asks and however often, so it never adds load on CoinGecko,
 * Jupiter or the RPC. ?fresh=1 asks for a new one: at most 2 a minute, past that it gets the shared one too.
 */
export async function GET(req: Request) {
  await connection();
  try {
    let body: Awaited<ReturnType<typeof runHealth>>;
    if (new URL(req.url).searchParams.get("fresh") === "1" && (await ration("health-fresh", 2))) {
      body = await runHealth();
      await putShared(kv, KEY, POLICY, body);
    } else {
      body = await shared(kv, KEY, POLICY, runHealth);
    }
    return Response.json(body, { status: body.status === "down" ? 503 : 200, headers: NO_STORE });
  } catch {
    return Response.json({ status: "busy", checks: {} }, { status: 503, headers: { ...NO_STORE, "retry-after": "10" } });
  }
}
