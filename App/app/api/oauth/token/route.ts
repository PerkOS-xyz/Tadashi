import { connection } from "next/server";
import { exchangeAssertion, GRANT_ASSERTION, GRANT_CLAIM, pollClaim, SCOPE } from "@/lib/agents/identity";
import { within } from "@/lib/rate";
import { redisConfigured } from "@/lib/stores/redis";

const HEADERS = { "cache-control": "no-store", pragma: "no-cache" };
const refuse = (error: string, status = 400, error_description?: string) => Response.json({ error, ...(error_description ? { error_description } : {}) }, { status, headers: HEADERS });

/** The token endpoint for registered agents: an identity assertion, or a claim, for a credential. Form or JSON. See /auth.md. */
export async function POST(req: Request) {
  await connection();
  if (!redisConfigured()) return refuse("temporarily_unavailable", 503);
  if (!(await within(req, "oauth-token", 30))) return refuse("slow_down", 429);
  const raw = (await req.text().catch(() => "")).slice(0, 4000);
  let p: Record<string, unknown> = {};
  if ((req.headers.get("content-type") ?? "").includes("application/json")) {
    try { p = (JSON.parse(raw) ?? {}) as Record<string, unknown>; } catch { return refuse("invalid_request"); }
  } else p = Object.fromEntries(new URLSearchParams(raw));
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  try {
    const grant = str(p.grant_type);
    if (grant !== GRANT_ASSERTION && grant !== GRANT_CLAIM) return refuse("unsupported_grant_type");
    const r = grant === GRANT_ASSERTION ? await exchangeAssertion(str(p.assertion)) : await pollClaim(str(p.claim_token));
    if (!r.ok) return refuse(r.error);
    return Response.json({ access_token: r.access_token, token_type: "Bearer", ...(r.expires_in ? { expires_in: r.expires_in } : {}), scope: SCOPE, plan: r.plan, callsPerMonth: r.callsPerMonth, callsPerMinute: r.callsPerMinute }, { headers: HEADERS });
  } catch {
    return refuse("server_error", 502);
  }
}
