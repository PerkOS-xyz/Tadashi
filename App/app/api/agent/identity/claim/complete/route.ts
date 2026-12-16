import { connection } from "next/server";
import { completeClaim } from "@/lib/agents/identity";
import { within } from "@/lib/rate";

const STATUS = { "expired": 410, "wrong-code": 404, "claimed": 409, "key-exists": 409, "bad-signature": 401 } as const;
const HEADERS = { "cache-control": "no-store" };
const str = (v: unknown, max: number) => (typeof v === "string" && v.length <= max ? v : "");

/** A person adopts an agent: { claim_token, user_code, address, message, signature (base64) }. */
export async function POST(req: Request) {
  await connection();
  if (!(await within(req, "agent-claim", 10))) return Response.json({ error: "slow_down" }, { status: 429, headers: HEADERS });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  try {
    const r = await completeClaim({ token: str(b?.claim_token, 60), code: str(b?.user_code, 20), address: str(b?.address, 44), message: str(b?.message, 600), signature: str(b?.signature, 200) });
    return r.ok ? Response.json({ registration_id: r.registration_id, label: r.label, claimed: true }, { headers: HEADERS }) : Response.json({ error: r.error }, { status: STATUS[r.error], headers: HEADERS });
  } catch {
    return Response.json({ error: "server_error" }, { status: 502, headers: HEADERS });
  }
}
