import "server-only";
// API keys, one per customer. Only the SHA-256 of a key is stored, so a copy of the database gives nobody a key.
// Free Trial keys are given to a wallet that signs for one (lib/api/self-serve.ts); any key can be created, changed and
// switched off with scripts/api-keys.mjs.
import { createHash } from "node:crypto";
import { isPlanId, KEY_PATTERN, type PlanId } from "@/lib/api/plans";
import { kv } from "@/lib/stores/redis";

export interface KeyRecord {
  /** Public id of the key ("k_1a2b3c4d"): what counters and logs carry, never the key itself. */
  id: string;
  /** Who it was given to, as a short label. */
  name: string;
  plan: PlanId;
  createdAt: string;
  disabled?: boolean;
  /** Until when the paid plan is on (ISO). Absent on a key given by hand without an end. */
  paidUntil?: string;
  /** The wallet that asked for it (a free key taken on the API page). */
  wallet?: string;
  /** An agent nobody adopted yet: guest limits, and the record expires by itself. */
  guest?: boolean;
}

export const hashKey = (raw: string) => createHash("sha256").update(raw).digest("hex");
export const keyRedisKey = (raw: string) => `tadashi:apikey:${hashKey(raw)}`;

/** The key a request carries: "Authorization: Bearer tds_…" or "x-tadashi-key: tds_…". Null unless it has the right shape. */
export function keyFromRequest(req: Request): string | null {
  const auth = req.headers.get("authorization") ?? "";
  const given = /^Bearer\s+(\S+)$/i.exec(auth)?.[1] ?? req.headers.get("x-tadashi-key") ?? "";
  return KEY_PATTERN.test(given) ? given : null;
}

export function parseRecord(raw: string | null): KeyRecord | null {
  if (!raw) return null;
  try {
    const r = JSON.parse(raw) as Partial<KeyRecord>;
    if (typeof r.id !== "string" || typeof r.name !== "string" || !isPlanId(r.plan) || typeof r.createdAt !== "string") return null;
    const paidUntil = typeof r.paidUntil === "string" && Number.isFinite(Date.parse(r.paidUntil)) ? r.paidUntil : undefined;
    return { id: r.id, name: r.name, plan: r.plan, createdAt: r.createdAt, disabled: r.disabled === true, ...(paidUntil ? { paidUntil } : {}), ...(typeof r.wallet === "string" ? { wallet: r.wallet } : {}), ...(r.guest === true ? { guest: true } : {}) };
  } catch {
    return null;
  }
}

/** The paid time of a key ran out: it works with the Trial limits until the next payment. */
export const paidTimeOver = (r: Pick<KeyRecord, "plan" | "paidUntil">, now: Date) => r.plan !== "trial" && Boolean(r.paidUntil) && Date.parse(r.paidUntil as string) <= now.getTime();

/** The plan whose limits apply right now. */
export const planInForce = (r: Pick<KeyRecord, "plan" | "paidUntil">, now: Date): PlanId => (paidTimeOver(r, now) ? "trial" : r.plan);

// A key is looked up once and remembered for 30 seconds on this server instance. Switching a key off takes that long at most.
const REMEMBER_MS = 30_000;
const g = globalThis as unknown as { __apiKeys?: Map<string, { at: number; record: KeyRecord | null }> };

export async function findKey(raw: string, now = Date.now()): Promise<KeyRecord | null> {
  const seen: Map<string, { at: number; record: KeyRecord | null }> = (g.__apiKeys ??= new Map());
  const k = keyRedisKey(raw);
  const hit = seen.get(k);
  if (hit && now - hit.at < REMEMBER_MS) return hit.record;
  const record = parseRecord(await kv.get(k));
  if (seen.size > 2000) seen.clear();
  seen.set(k, { at: now, record });
  return record;
}

/** Writes a key's record back (a plan paid for) and makes this instance forget the old one. */
export async function saveKey(redisKey: string, record: KeyRecord) {
  const { disabled, ...rest } = record;
  await kv.setForever(redisKey, JSON.stringify(disabled ? { ...rest, disabled: true } : rest));
  g.__apiKeys?.delete(redisKey);
}

/** The record as stored now, skipping this instance's memory. */
export const freshKey = async (redisKey: string) => parseRecord(await kv.get(redisKey));

const DAY_TTL = 100 * 86_400;
const MONTH_TTL = 400 * 86_400;
export const usageKeys = (id: string, now: Date) => ({
  minute: `tadashi:api:min:${id}:${Math.floor(now.getTime() / 60_000)}`,
  day: `tadashi:api:day:${id}:${now.toISOString().slice(0, 10)}`,
  month: `tadashi:api:month:${id}:${now.toISOString().slice(0, 7)}`,
});

/** Counts one call for this key and returns the counts including it. */
export async function countCall(id: string, now: Date) {
  const k = usageKeys(id, now);
  const [minute, month] = await Promise.all([kv.incr(k.minute, 120), kv.incr(k.month, MONTH_TTL)]);
  return { minute, month };
}

/** A call that went through and is kept: counted in the day's total (for the usage endpoint). */
export const countDay = (id: string, now: Date) => kv.incr(usageKeys(id, now).day, DAY_TTL).catch(() => 0);

/** Takes a call back from the month: one refused by the limits, or one that failed on Tadashi's side. */
export const refundCall = (id: string, now: Date) => kv.decr(usageKeys(id, now).month).catch(() => {});

export async function readUsage(id: string, now: Date, days = 30) {
  const dates = Array.from({ length: days }, (_, i) => new Date(now.getTime() - i * 86_400_000));
  const [month, ...calls] = await Promise.all([kv.get(usageKeys(id, now).month), ...dates.map((d) => kv.get(usageKeys(id, d).day))]);
  const byDay = dates.map((d, i) => ({ day: d.toISOString().slice(0, 10), calls: Number(calls[i] ?? 0) })).filter((d) => d.calls > 0);
  return { month: Math.max(0, Number(month ?? 0)), byDay };
}
