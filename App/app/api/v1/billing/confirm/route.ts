import { confirmPayment, isPaidPlan, PAID_PLANS } from "@/lib/api/billing";
import { ApiError, withKeyFree } from "@/lib/api/gate";
import { within } from "@/lib/rate";

/** After paying: reads this key's payments on Solana and switches the plan on. POST {"plan": "starter" | "pro"}. Not counted as a call. */
export async function POST(req: Request) {
  return withKeyFree(req, async (ctx) => {
    // Each confirmation reads Solana several times: a handful a minute is plenty.
    if (!(await within(req, `api-billing:${ctx.key.id}`, 6))) throw new ApiError("rate-limited", "Too many confirmations this minute. Wait and try again.", 60);
    const body = (await req.json().catch(() => null)) as { plan?: unknown } | null;
    if (!isPaidPlan(body?.plan)) throw new ApiError("invalid-request", `Send the plan you paid for: {"plan": "${PAID_PLANS.join('"} or {"plan": "')}"}.`);
    return confirmPayment(ctx, body.plan);
  });
}
