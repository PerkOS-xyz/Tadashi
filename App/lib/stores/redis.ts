import "server-only";
// Upstash Redis (REST) adapter for SnapshotStore. No SDK: plain fetch.
import type { SnapshotStore } from "@/lib/core/types";

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";

async function cmd(args: (string | number)[]) {
  const res = await fetch(URL_, {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  return ((await res.json()) as { result: unknown }).result;
}

export const redisConfigured = () => Boolean(URL_ && TOKEN);

export const redisStore: SnapshotStore = {
  name: "redis",
  async append(day, record) {
    await cmd(["RPUSH", `tadashi:close:${day}`, JSON.stringify(record)]);
  },
  async read(day) {
    const rows = (await cmd(["LRANGE", `tadashi:close:${day}`, 0, -1])) as string[];
    return rows.map((r) => JSON.parse(r));
  },
};
