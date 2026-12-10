import "server-only";
// A small per-instance brake on bursts from one client (not a global quota).
const g = globalThis as unknown as { __rate?: Map<string, number[]> };

export function clientKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") ?? "";
  return (fwd.split(",")[0] || req.headers.get("x-real-ip") || "local").trim();
}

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
