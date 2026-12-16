import { errorResponse, identify } from "@/lib/api/gate";
import { checkUrl, deliver, newSecret, readWebhook, removeWebhook, saveWebhook } from "@/lib/api/webhooks";
import { within } from "@/lib/rate";

/**
 * The key's webhook: one https address that gets a signed POST when a covered mint's rules change.
 * GET shows it, PUT { url } sets it (and returns its secret once), POST sends a test event, DELETE removes it.
 * Starter and Pro only. Not counted as calls.
 */
const paidOnly = () => errorResponse("invalid-request", { message: "Webhooks come with the Starter and Pro plans. GET /api/v1/billing shows how to pay for one." });
const view = (r: Awaited<ReturnType<typeof readWebhook>>) => (r ? { url: r.url, createdAt: r.createdAt, lastDelivery: r.last ?? null } : null);

async function ctxFor(req: Request) {
  const ctx = await identify(req);
  if (ctx instanceof Response) return ctx;
  if (!(await within(req, `api-webhook:${ctx.key.id}`, 10))) return errorResponse("rate-limited", { retryAfterSeconds: 60 });
  return ctx;
}

export async function GET(req: Request) {
  const ctx = await ctxFor(req);
  if (ctx instanceof Response) return ctx;
  return Response.json({ webhook: view(await readWebhook(ctx.key.id)) }, { headers: { "cache-control": "no-store" } });
}

export async function PUT(req: Request) {
  const ctx = await ctxFor(req);
  if (ctx instanceof Response) return ctx;
  if (ctx.plan.priceUsd === 0) return paidOnly();
  const body = (await req.json().catch(() => null)) as { url?: unknown } | null;
  const url = checkUrl(body?.url);
  if (!url) return errorResponse("invalid-request", { message: "url must be an https address on a public host name, port 443." });
  const r = { keyId: ctx.key.id, redisKey: ctx.redisKey, url, secret: newSecret(), createdAt: ctx.now.toISOString() };
  await saveWebhook(r);
  // The secret is shown this once; setting the webhook again makes a new one.
  return Response.json({ webhook: view(r), secret: r.secret }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const ctx = await ctxFor(req);
  if (ctx instanceof Response) return ctx;
  if (ctx.plan.priceUsd === 0) return paidOnly();
  const r = await readWebhook(ctx.key.id);
  if (!r) return errorResponse("not-found", { message: "No webhook set. PUT /api/v1/webhook with { \"url\": \"https://…\" } first." });
  const status = await deliver(r, "test", { count: 0, changes: [] }, ctx.now);
  return Response.json({ delivered: status != null && status >= 200 && status < 300, status }, { headers: { "cache-control": "no-store" } });
}

export async function DELETE(req: Request) {
  const ctx = await ctxFor(req);
  if (ctx instanceof Response) return ctx;
  await removeWebhook(ctx.key.id);
  return Response.json({ webhook: null }, { headers: { "cache-control": "no-store" } });
}
