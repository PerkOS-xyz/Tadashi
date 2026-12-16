import "server-only";
// The door of every paid endpoint: finds the key, applies the plan's limits, counts the call, and writes the same
// headers and error shape everywhere. A call Tadashi could not answer (5xx) is not counted against the month.
import { connection } from "next/server";
import { countCall, countDay, findKey, keyFromRequest, keyRedisKey, planInForce, refundCall, type KeyRecord } from "@/lib/api/keys";
import { GUEST_PLAN, judgeUsage, nextMonthStart, PLANS, type Plan } from "@/lib/api/plans";
import { clientKey } from "@/lib/rate";
import { redisConfigured } from "@/lib/stores/redis";
import { challenge, payPerCall, terms } from "@/lib/x402/pay-per-call";
import { H_SIGNATURE } from "@/lib/x402/protocol";

export type ApiErrorCode =
  | "unauthorized" | "key-disabled" | "rate-limited" | "quota-exceeded" | "invalid-request" | "not-covered" | "not-found" | "busy" | "upstream-unavailable" | "not-configured" | "payments-off";

const MESSAGES: Record<ApiErrorCode, string> = {
  "unauthorized": "Send your key as 'Authorization: Bearer tds_…'. Get a free one at https://www.tadashi.app/en/developers#key",
  "key-disabled": "This key has been switched off. Write to contact@perkos.xyz.",
  "rate-limited": "Too many calls this minute for your plan. Wait and try again.",
  "quota-exceeded": "Your plan's calls for this month are used up.",
  "invalid-request": "The request is not valid.",
  "not-covered": "Tadashi doesn't cover this stock or token. GET /api/v1/tokens lists what it covers.",
  "not-found": "Not found.",
  "busy": "Tadashi is answering too many new checks right now. Try again in a few seconds. This call was not counted.",
  "upstream-unavailable": "Solana or Jupiter didn't answer. Try again in a moment. This call was not counted.",
  "not-configured": "The API is not available on this server.",
  "payments-off": "Paying from the API is not switched on yet. Write to contact@perkos.xyz to pay for a plan.",
};
const STATUS: Record<ApiErrorCode, number> = {
  "unauthorized": 401, "key-disabled": 403, "rate-limited": 429, "quota-exceeded": 429, "invalid-request": 400, "not-covered": 404, "not-found": 404, "busy": 503, "upstream-unavailable": 502, "not-configured": 503, "payments-off": 503,
};

/** An error a handler throws to answer with one of the codes above. */
export class ApiError extends Error {
  constructor(public code: ApiErrorCode, message?: string, public retryAfterSeconds?: number) {
    super(message ?? MESSAGES[code]);
  }
}

export function errorResponse(code: ApiErrorCode, extra: { message?: string; retryAfterSeconds?: number; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { "cache-control": "no-store", ...extra.headers };
  if (extra.retryAfterSeconds) headers["retry-after"] = String(extra.retryAfterSeconds);
  return Response.json({ error: { code, message: extra.message ?? MESSAGES[code] } }, { status: STATUS[code], headers });
}

export function limitHeaders(plan: Plan, remainingMinute: number, remainingMonth: number, now: Date): Record<string, string> {
  return {
    "x-tadashi-plan": plan.id,
    "x-ratelimit-limit": String(plan.perMinute),
    "x-ratelimit-remaining": String(Math.max(0, remainingMinute)),
    "x-quota-limit": String(plan.perMonth),
    "x-quota-remaining": String(Math.max(0, remainingMonth)),
    "x-quota-reset": nextMonthStart(now).toISOString(),
  };
}

/** `plan` is the one whose limits apply now: Trial when a paid plan's time has run out. `redisKey` is where the key's record lives. */
export interface ApiContext { key: KeyRecord; plan: Plan; now: Date; redisKey: string }

// A brake on guessing keys: after 30 refused attempts in a minute from one address, that address waits out the minute
// (no lookup is made for it). Per server instance; real customers never get near it.
const MAX_REFUSED = 30;
const g = globalThis as unknown as { __apiRefused?: Map<string, { minute: number; n: number }> };
const refusedBy = (ip: string, minute: number) => {
  const m: Map<string, { minute: number; n: number }> = (g.__apiRefused ??= new Map());
  const hit = m.get(ip);
  return { m, n: hit && hit.minute === minute ? hit.n : 0 };
};

const HOW_TO_SIGN_IN = { "www-authenticate": 'Bearer realm="tadashi", resource_metadata="https://www.tadashi.app/.well-known/oauth-protected-resource"' };

/** Finds the key of a request. A Response means "stop here". Does not count anything. */
export async function identify(req: Request): Promise<ApiContext | Response> {
  await connection();
  if (!redisConfigured()) return errorResponse("not-configured");
  const ip = clientKey(req);
  const minute = Math.floor(Date.now() / 60_000);
  const refused = refusedBy(ip, minute);
  if (refused.n >= MAX_REFUSED) return errorResponse("rate-limited", { message: "Too many calls without a valid key from this address. Wait a minute.", retryAfterSeconds: 60 });
  const raw = keyFromRequest(req);
  const key = raw ? await findKey(raw) : null;
  if (!key) {
    if (refused.m.size > 5000) refused.m.clear();
    refused.m.set(ip, { minute, n: refused.n + 1 });
    return errorResponse("unauthorized", { headers: HOW_TO_SIGN_IN });
  }
  if (key.disabled) return errorResponse("key-disabled");
  const now = new Date();
  return { key, plan: key.guest ? GUEST_PLAN : PLANS[planInForce(key, now)], now, redisKey: keyRedisKey(raw as string) };
}

const failed = (err: unknown) => (err instanceof ApiError ? err : new ApiError("upstream-unavailable"));

/** A call that carries no key: pay for just this one (x402), or be told how. Null when paying per call is off. */
async function withoutKey(req: Request, handler: (ctx: { now: Date }) => Promise<unknown>): Promise<Response | null> {
  if (req.headers.get("authorization") || req.headers.get("x-tadashi-key")) return null;
  await connection();
  if (!redisConfigured()) return null;
  const t = await terms();
  if (!t) return null;
  // Asking without paying costs Tadashi nothing: no source is read and nothing is written.
  if (!req.headers.get(H_SIGNATURE)) return challenge(req, t, undefined, HOW_TO_SIGN_IN);
  return payPerCall(req, t, async () => {
    try {
      return { body: await handler({ now: new Date() }) };
    } catch (err) {
      const e = failed(err);
      return errorResponse(e.code, { message: `${e.message} Nothing was charged.`, retryAfterSeconds: e.retryAfterSeconds });
    }
  });
}

/** Runs a paid endpoint: key, limits, count, then the handler. The handler returns the JSON body or throws ApiError. */
export async function withApiKey(req: Request, handler: (ctx: { now: Date }) => Promise<unknown>): Promise<Response> {
  const paid = await withoutKey(req, handler);
  if (paid) return paid;
  const ctx = await identify(req);
  if (ctx instanceof Response) return ctx;
  const { key, plan, now } = ctx;
  const used = await countCall(key.id, now);
  const verdict = judgeUsage(plan, used, now);
  if (!verdict.ok) {
    // A refused call doesn't use up the month.
    await refundCall(key.id, now);
    const month = used.month - 1;
    return errorResponse(verdict.code, { retryAfterSeconds: verdict.retryAfterSeconds, headers: limitHeaders(plan, plan.perMinute - used.minute, plan.perMonth - month, now) });
  }
  try {
    const body = await handler(ctx);
    await countDay(key.id, now);
    return Response.json(body, { headers: { "cache-control": "no-store", ...limitHeaders(plan, verdict.remainingMinute, verdict.remainingMonth, now) } });
  } catch (err) {
    const e = failed(err);
    const ours = STATUS[e.code] >= 500;
    if (ours) await refundCall(key.id, now);
    else await countDay(key.id, now);
    return errorResponse(e.code, {
      message: e.message,
      retryAfterSeconds: e.retryAfterSeconds,
      headers: limitHeaders(plan, verdict.remainingMinute, verdict.remainingMonth + (ours ? 1 : 0), now),
    });
  }
}

/** Runs an endpoint that needs a key but is not counted as a call (billing). A guest agent can't pay for a plan: its key lasts a day. */
export async function withKeyFree(req: Request, handler: (ctx: ApiContext) => Promise<unknown>): Promise<Response> {
  const ctx = await identify(req);
  if (ctx instanceof Response) return ctx;
  if (ctx.key.guest) return errorResponse("invalid-request", { message: "This is a guest key and it ends within a day. A person has to adopt the agent first: https://www.tadashi.app/auth.md" });
  try {
    return Response.json(await handler(ctx), { headers: { "cache-control": "no-store", "x-tadashi-plan": ctx.plan.id } });
  } catch (err) {
    const e = failed(err);
    return errorResponse(e.code, { message: e.message, retryAfterSeconds: e.retryAfterSeconds });
  }
}
