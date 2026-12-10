import "server-only";
// Partner access (the Aun bot on X): shared key, rate limits, and per-source counters.
import { timingSafeEqual } from "node:crypto";
import { kv } from "@/lib/stores/redis";

const PER_MINUTE = 60;
const PER_DAY = Number(process.env.PARTNER_DAILY_CAP || 2000);

/** True when the request carries the partner key (x-tadashi-key), compared in constant time. */
export function partnerAuthorized(req: Request): boolean {
  const want = process.env.TADASHI_PARTNER_KEY || "";
  if (!want) return false;
  const given = Buffer.from(req.headers.get("x-tadashi-key") ?? "");
  const expected = Buffer.from(want);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const today = (d = new Date()) => d.toISOString().slice(0, 10);

/** Shared limits for partner calls, counted in Redis so every server instance sees them. */
export async function partnerAllow(): Promise<{ ok: true } | { ok: false; error: "partner-rate" | "partner-daily-cap" }> {
  const minute = Math.floor(Date.now() / 60_000);
  if ((await kv.incr(`tadashi:partner:min:${minute}`, 120)) > PER_MINUTE) return { ok: false, error: "partner-rate" };
  if ((await kv.incr(`tadashi:partner:day:${today()}`, 2 * 86_400)) > PER_DAY) return { ok: false, error: "partner-daily-cap" };
  return { ok: true };
}

export const isSource = (s: unknown): s is string => typeof s === "string" && /^[a-z0-9_-]{1,20}$/.test(s);

/** Daily counters per source: "checks" (receipts made) and "visits" (receipt pages opened with ?s=). */
export async function countStat(source: string, kind: "checks" | "visits") {
  if (!isSource(source)) return;
  await kv.incr(`tadashi:stats:${today()}:${source}:${kind}`, 90 * 86_400).catch(() => {});
}

export async function readStats(days: number) {
  const out: { day: string; sources: Record<string, { checks: number; visits: number }> }[] = [];
  for (let i = 0; i < days; i++) {
    const day = today(new Date(Date.now() - i * 86_400_000));
    const keys = await kv.keys(`tadashi:stats:${day}:*`);
    const sources: Record<string, { checks: number; visits: number }> = {};
    for (const k of keys) {
      const [, , , source, kind] = k.split(":");
      const n = Number((await kv.get(k)) ?? 0);
      sources[source] ??= { checks: 0, visits: 0 };
      if (kind === "checks" || kind === "visits") sources[source][kind] = n;
    }
    out.push({ day, sources });
  }
  return out;
}

/** One step of a web visit (lib/funnel.ts), counted per day and per source. Kept 90 days. */
export async function countFunnel(event: string, source: string) {
  if (!isSource(source)) return;
  await kv.incr(`tadashi:funnel:${today()}:${event}:${source}`, 90 * 86_400).catch(() => {});
}

/** Per day: totals per step, and the same split by source (x, google, direct, aun...). */
export async function readFunnel(days: number) {
  const out: { day: string; steps: Record<string, number>; bySource: Record<string, Record<string, number>> }[] = [];
  for (let i = 0; i < days; i++) {
    const day = today(new Date(Date.now() - i * 86_400_000));
    const keys = await kv.keys(`tadashi:funnel:${day}:*`);
    const steps: Record<string, number> = {};
    const bySource: Record<string, Record<string, number>> = {};
    for (const k of keys) {
      const [, , , event, source] = k.split(":");
      const n = Number((await kv.get(k)) ?? 0);
      steps[event] = (steps[event] ?? 0) + n;
      (bySource[source] ??= {})[event] = n;
    }
    out.push({ day, steps, bySource });
  }
  return out;
}
