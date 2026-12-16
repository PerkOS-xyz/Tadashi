import { errorResponse, identify, limitHeaders } from "@/lib/api/gate";
import { paidTimeOver, readUsage } from "@/lib/api/keys";
import { nextMonthStart } from "@/lib/api/plans";
import { within } from "@/lib/rate";

/** What this key has used: the plan, the calls this month and per day. Free: it is not counted as a call. */
export async function GET(req: Request) {
  const ctx = await identify(req);
  if (ctx instanceof Response) return ctx;
  const { key, plan, now } = ctx;
  if (!(await within(req, `api-usage:${key.id}`, 30))) return errorResponse("rate-limited", { retryAfterSeconds: 60 });
  const used = await readUsage(key.id, now);
  return Response.json(
    {
      key: { id: key.id, name: key.name, createdAt: key.createdAt },
      // The plan whose limits apply now. When a paid plan's time runs out, that is Trial until the next payment.
      plan: { id: plan.id, name: plan.name, priceUsd: plan.priceUsd, callsPerMonth: plan.perMonth, callsPerMinute: plan.perMinute },
      paid: { plan: key.plan, until: key.paidUntil ?? null, timeOver: paidTimeOver(key, now) },
      month: { used: used.month, remaining: Math.max(0, plan.perMonth - used.month), resetsAt: nextMonthStart(now).toISOString() },
      days: used.byDay,
    },
    { headers: { "cache-control": "no-store", ...limitHeaders(plan, plan.perMinute, plan.perMonth - used.month, now) } },
  );
}
