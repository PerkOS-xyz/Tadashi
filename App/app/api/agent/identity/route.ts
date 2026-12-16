import { connection } from "next/server";
import { agentRegistrationOn, registerAgent } from "@/lib/agents/identity";
import { within, clientKey } from "@/lib/rate";
import { redisConfigured } from "@/lib/stores/redis";

const HEADERS = { "cache-control": "no-store" };

/** An AI agent registers by itself: { type: "anonymous", label? }. See /auth.md. */
export async function POST(req: Request) {
  await connection();
  if (!redisConfigured() || !agentRegistrationOn()) return Response.json({ error: "temporarily_unavailable" }, { status: 503, headers: HEADERS });
  if (!(await within(req, "agent-identity", 6))) return Response.json({ error: "slow_down", error_description: "Wait a minute." }, { status: 429, headers: HEADERS });
  const b = (await req.json().catch(() => null)) as { type?: unknown; label?: unknown } | null;
  if (b?.type !== "anonymous") return Response.json({ error: "invalid_request", error_description: 'Send { "type": "anonymous" }. An agent with a Solana wallet can use POST /api/v1/keys instead. See https://www.tadashi.app/auth.md' }, { status: 400, headers: HEADERS });
  try {
    const r = await registerAgent(b.label, clientKey(req));
    if (!r) return Response.json({ error: "access_denied", error_description: "Too many new agents today from here. Don't retry in a loop; try tomorrow, or use a wallet." }, { status: 429, headers: HEADERS });
    return Response.json(r, { headers: HEADERS });
  } catch {
    return Response.json({ error: "server_error" }, { status: 502, headers: HEADERS });
  }
}
