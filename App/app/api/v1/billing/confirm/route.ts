import { confirmPayment, isPaidPlan, PAID_PLANS } from "@/lib/api/billing";
import { ApiError, withKeyFree } from "@/lib/api/gate";
import { within } from "@/lib/rate";

/** After paying: reads this key's payments on Solana and switches the plan on. POST {"plan": "starter" | "pro", "signature"?: the payment's transaction}. Not counted as a call. */
export async function POST(req: Request) {
  return withKeyFree(req, async (ctx) => {
    // Each confirmation reads Solana several times: a handful a minute is plenty.
    if (!(await within(req, `api-billing:${ctx.key.id}`, 6))) throw new ApiError("rate-limited", "Too many confirmations this minute. Wait and try again.", 60);
    const body = (await req.json().catch(() => null)) as { plan?: unknown; signature?: unknown } | null;
    if (!isPaidPlan(body?.plan)) throw new ApiError("invalid-request", `Send the plan you paid for: {"plan": "${PAID_PLANS.join('"} or {"plan": "')}"}.`);
    const signature = body.signature;
    if (signature !== undefined && !(typeof signature === "string" && /^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature))) throw new ApiError("invalid-request", "`signature` is the payment's transaction signature on Solana. It can be left out.");
    return confirmPayment(ctx, body.plan, signature);
  });
}
