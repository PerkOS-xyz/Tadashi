import { connection } from "next/server";
import { partnerAuthorized, readFunnel, readStats } from "@/lib/partner";

/** Daily checks and receipt visits per source (e.g. "aun", "web"), plus the web funnel per step and source. Partner key required. ?days=1..30 */
export async function GET(req: Request) {
  await connection();
  if (!partnerAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const days = Math.min(30, Math.max(1, Number(new URL(req.url).searchParams.get("days") ?? 7) || 7));
  const [stats, funnel] = await Promise.all([readStats(days), readFunnel(days)]);
  return Response.json({ days: stats, funnel }, { headers: { "cache-control": "no-store" } });
}
