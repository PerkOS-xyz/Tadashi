import { connection } from "next/server";
import { partnerAuthorized, readStats } from "@/lib/partner";

/** Daily checks and receipt visits per source (e.g. "aun", "web"). Partner key required. ?days=1..30 */
export async function GET(req: Request) {
  await connection();
  if (!partnerAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const days = Math.min(30, Math.max(1, Number(new URL(req.url).searchParams.get("days") ?? 7) || 7));
  return Response.json({ days: await readStats(days) }, { headers: { "cache-control": "no-store" } });
}
