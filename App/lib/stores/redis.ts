import "server-only";
// Upstash Redis (REST) adapter for SnapshotStore. No SDK: plain fetch.
import type { ReceiptStore, SnapshotStore, StoredReceipt } from "@/lib/core/types";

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

export const redisReceipts: ReceiptStore = {
  async save(r) {
    return (await cmd(["SET", `tadashi:receipt:${r.id}`, JSON.stringify(r), "NX"])) === "OK";
  },
  async load(id) {
    const raw = (await cmd(["GET", `tadashi:receipt:${id}`])) as string | null;
    return raw ? (JSON.parse(raw) as StoredReceipt) : null;
  },
  async setAnchor(id, anchor) {
    const r = await this.load(id);
    if (!r || r.anchor) return;
    await cmd(["SET", `tadashi:receipt:${id}`, JSON.stringify({ ...r, anchor }), "XX"]);
  },
};

// Count and expiry in one step: a counter left without an end would keep its visitor out for good.
const COUNT = "local n = redis.call('INCR', KEYS[1]) if n == 1 or redis.call('TTL', KEYS[1]) < 0 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return n";

/** Small key-value helpers on the same Redis, for counters, locks and cached responses. */
export const kv = {
  async incr(key: string, ttlSeconds: number): Promise<number> {
    return Number(await cmd(["EVAL", COUNT, 1, key, ttlSeconds]));
  },
  /** Takes one back (a call that failed on our side is not counted). */
  async decr(key: string): Promise<void> {
    await cmd(["DECR", key]);
  },
  async setNx(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    return (await cmd(["SET", key, value, "NX", "EX", ttlSeconds])) === "OK";
  },
  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await cmd(["SET", key, value, "EX", ttlSeconds]);
  },
  async get(key: string): Promise<string | null> {
    return (await cmd(["GET", key])) as string | null;
  },
  async del(key: string): Promise<void> {
    await cmd(["DEL", key]);
  },
  /** The whole of a kept list. */
  async range(key: string): Promise<string[]> {
    return ((await cmd(["LRANGE", key, "0", "-1"])) as string[] | null) ?? [];
  },
  /** Adds to the end of a list that is kept (no expiry): the record of payments. */
  async push(key: string, value: string): Promise<void> {
    await cmd(["RPUSH", key, value]);
  },
  /** Sets a value that is kept (no expiry), only if the key is new. */
  async setNxForever(key: string, value: string): Promise<boolean> {
    return (await cmd(["SET", key, value, "NX"])) === "OK";
  },
  async setForever(key: string, value: string): Promise<void> {
    await cmd(["SET", key, value]);
  },
  async keys(pattern: string): Promise<string[]> {
    return ((await cmd(["KEYS", pattern])) as string[]) ?? [];
  },
};

async function pipeline(cmds: (string | number)[][]) {
  const res = await fetch(`${URL_.replace(/\/$/, "")}/pipeline`, {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(cmds),
    cache: "no-store",
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  const out = (await res.json()) as { result?: unknown; error?: string }[];
  const bad = out.find((r) => r.error);
  if (bad) throw new Error(`Redis: ${bad.error}`);
  return out.map((r) => r.result);
}

/** Counters of lib/meter.ts: one hash per service and day or month, kept for good. */
export const usageStore = {
  /** Adds to each hash's fields in one trip; returns, for each hash, the new value of its first field. */
  async add(rows: { key: string; fields: Record<string, number> }[]): Promise<number[]> {
    if (!rows.length) return [];
    const firsts: number[] = [];
    const cmds: (string | number)[][] = [];
    for (const r of rows) {
      firsts.push(cmds.length);
      for (const [f, n] of Object.entries(r.fields)) cmds.push(["HINCRBY", r.key, f, Math.round(n)]);
    }
    const out = await pipeline(cmds);
    return firsts.map((i) => Number(out[i]));
  },
  async read(key: string): Promise<Record<string, number>> {
    const flat = ((await cmd(["HGETALL", key])) ?? []) as string[] | Record<string, string>;
    const pairs = Array.isArray(flat) ? flat.flatMap((v, i) => (i % 2 ? [] : [[v, flat[i + 1]] as const])) : Object.entries(flat);
    return Object.fromEntries(pairs.map(([k, v]) => [k, Number(v)]));
  },
  /** Keeps the last `keep` reports of a list. */
  async keepReport(key: string, value: string, keep: number): Promise<void> {
    await pipeline([["RPUSH", key, value], ["LTRIM", key, -keep, -1]]);
  },
};
