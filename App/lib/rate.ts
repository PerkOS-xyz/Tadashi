import "server-only";
// Brakes. `within` counts one visitor across every server instance (Redis), `ration` counts everybody together.
// An address is never stored: only a salted hash of it, and only while its window lasts.
import { createHash } from "node:crypto";
import { kv, redisConfigured } from "@/lib/stores/redis";

const g = globalThis as unknown as { __rate?: Map<string, number[]> };

export function clientKey(req: Request | Headers): string {
  const h = req instanceof Headers ? req : req.headers;
  const fwd = h.get("x-forwarded-for") ?? "";
  return (fwd.split(",")[0] || h.get("x-real-ip") || "local").trim();
}

/** What an address is mixed with before it is hashed. Private, so nobody can work the address back from a hash. */
export const addressSalt = () => process.env.TADASHI_EVENT_SALT || createHash("sha256").update(`tadashi-address-salt:${process.env.CRON_SECRET ?? ""}`).digest("hex");

/** A visitor as the counters see them. IPv6 by its /64: one connection owns that whole block. */
export function visitorHash(ip: string): string {
  const id = ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
  return createHash("sha256").update(`${id}:${addressSalt()}`).digest("hex").slice(0, 16);
}

/** The brake of this server instance alone: what is left when Redis doesn't answer. */
export function allow(req: Request, route: string, limit: number, windowMs = 60_000): boolean {
  const now = Date.now();
  const m: Map<string, number[]> = (g.__rate ??= new Map<string, number[]>());
  const key = `${route}:${clientKey(req)}`;
  const recent = (m.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  m.set(key, recent);
  if (m.size > 5000) for (const [k, v] of m) if (!v.length || now - v[v.length - 1] > windowMs) m.delete(k);
  return recent.length <= limit;
}

/** At most `limit` of `route` per visitor and window, counted once for the whole app. */
export async function within(req: Request, route: string, limit: number, windowSeconds = 60): Promise<boolean> {
  if (!allow(req, route, limit, windowSeconds * 1000)) return false; // already over on this instance: no need to ask Redis
  if (!redisConfigured()) return true;
  const slot = Math.floor(Date.now() / 1000 / windowSeconds);
  const n = await kv.incr(`tadashi:rl:${route}:${visitorHash(clientKey(req))}:${slot}`, windowSeconds + 5).catch(() => 0);
  return n <= limit;
}

/** At most `limit` of something per window for everybody together: the last wall when the visits come from many addresses. */
export async function ration(name: string, limit: number, windowSeconds = 60): Promise<boolean> {
  if (!redisConfigured()) return true;
  const slot = Math.floor(Date.now() / 1000 / windowSeconds);
  const n = await kv.incr(`tadashi:ration:${name}:${slot}`, windowSeconds + 5).catch(() => 0);
  return n <= limit;
}
