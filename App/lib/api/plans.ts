// The API plans: what each costs and how much it can call. One table, read by the gate, the docs page and the
// admin script, so the limits a customer reads are the limits the server enforces. Pure: no I/O.

export interface Plan {
  id: PlanId | "guest";
  name: string;
  /** USD per month. 0 is the trial key, free for a wallet that signs for one. */
  priceUsd: number;
  /** Calls per calendar month (UTC). */
  perMonth: number;
  /** Calls per minute. */
  perMinute: number;
}

export type PlanId = "trial" | "starter" | "pro";

export const PLANS: Record<PlanId, Plan> = {
  trial: { id: "trial", name: "Trial", priceUsd: 0, perMonth: 500, perMinute: 10 },
  starter: { id: "starter", name: "Starter", priceUsd: 49, perMonth: 10_000, perMinute: 30 },
  pro: { id: "pro", name: "Pro", priceUsd: 149, perMonth: 100_000, perMinute: 120 },
};

/** Not a plan one can choose: what an agent without a wallet gets for a day, until a person adopts it (lib/agents/identity.ts). */
export const GUEST_PLAN: Plan = { id: "guest", name: "Guest", priceUsd: 0, perMonth: 25, perMinute: 5 };
export const GUEST_SECONDS = 86_400;

export const PLAN_IDS = Object.keys(PLANS) as PlanId[];
export const isPlanId = (s: unknown): s is PlanId => typeof s === "string" && s in PLANS;

/** A key as customers hold it: "tds_" and 40 hex characters (20 random bytes). Only its SHA-256 is stored. */
export const KEY_PATTERN = /^tds_[0-9a-f]{40}$/;
export const KEY_PREFIX = "tds_";

/** "2026-12": the month a call is counted in (UTC). */
export const monthOf = (d: Date) => d.toISOString().slice(0, 7);
/** The first instant of the next month (UTC): when the monthly count starts again. */
export const nextMonthStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));

export interface Usage { minute: number; month: number }

export type Verdict =
  | { ok: true; remainingMinute: number; remainingMonth: number }
  | { ok: false; code: "rate-limited" | "quota-exceeded"; retryAfterSeconds: number };

/**
 * Whether a call fits the plan, given the counts that already include it. The minute limit is checked first:
 * it clears by itself in seconds, the monthly one doesn't.
 */
export function judgeUsage(plan: Plan, used: Usage, now: Date): Verdict {
  if (used.minute > plan.perMinute) return { ok: false, code: "rate-limited", retryAfterSeconds: 60 - now.getUTCSeconds() };
  if (used.month > plan.perMonth) return { ok: false, code: "quota-exceeded", retryAfterSeconds: Math.max(1, Math.ceil((nextMonthStart(now).getTime() - now.getTime()) / 1000)) };
  return { ok: true, remainingMinute: plan.perMinute - used.minute, remainingMonth: plan.perMonth - used.month };
}

/** "10,000": a limit as the docs word it. */
export const formatCount = (n: number) => n.toLocaleString("en-US");
