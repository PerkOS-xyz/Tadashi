import "server-only";
// What every outside service costs Tadashi, counted as it happens, with a ceiling for the ones that bill.
//
// Billed services (CoinGecko, Claude, ElevenLabs) are spent through `spend`: the amount is taken from the day's and the
// month's budget BEFORE the call, in one atomic step, so many servers at once can't go over it together. Over budget, or
// if the count can't be kept, the call is not made and the app uses its fallback. What the service didn't bill is given
// back. Free services (Jupiter, GeckoTerminal, Solana nodes) are only counted, in small batches.
//
// Read it with `npm run usage`, and at /api/health (budgets).
import { redisConfigured, usageStore } from "@/lib/stores/redis";

export type Billed = "coingecko" | "claude" | "elevenlabs";
export type Service = Billed | "geckoterminal" | "jupiter" | "solana" | "x402" | "door";

export interface Budget { unit: string; day: number; month: number }
const env = (name: string) => { const n = Number(process.env[name]); return Number.isFinite(n) && n > 0 ? n : null; };
/** Never the whole plan: the last tenth is left for what can't be foreseen. */
const MARGIN = 0.9;
const plan = (unit: string, month: number, day: number | null): Budget => ({ unit, month: Math.floor(month), day: Math.floor(day ?? month / 30) });

/** The ceilings. Each plan's size is set in the environment when it changes; a day is a thirtieth of the month unless set. */
export function budgetOf(s: Billed): Budget {
  // 1 successful call = 1 credit (docs.coingecko.com). The Analyst plan has 500,000 a month.
  if (s === "coingecko") return plan("credits", (env("COINGECKO_MONTHLY_CREDITS") ?? 500_000) * MARGIN, env("COINGECKO_DAILY_CREDITS"));
  // Millionths of a dollar, from the tokens each answer reports.
  if (s === "claude") return plan("microUSD", (env("CLAUDE_MONTHLY_USD") ?? 30) * 1e6, (env("CLAUDE_DAILY_USD") ?? 2) * 1e6);
  // Characters spoken; each use of the microphone counts as 200 (lib/aun/eleven.ts).
  // The Starter plan has 40,000 credits a month. Over it, Aun speaks with the browser's own voice.
  return plan("characters", env("ELEVENLABS_MONTHLY_CHARS") ?? 40_000, env("ELEVENLABS_DAILY_CHARS") ?? 5_000);
}
export const BILLED: Billed[] = ["coingecko", "claude", "elevenlabs"];

export class OverBudget extends Error {
  constructor(public service: Billed, public why: "day" | "month" | "no-count") { super(`${service}: ${why === "no-count" ? "usage can't be counted" : `the ${why}'s budget is used`}`); }
}

// Kept for good: a few hundred bytes a day, and the only record of what was spent.
export const dayKey = (s: Service, d: Date) => `tadashi:use:${s}:${d.toISOString().slice(0, 10)}`;
export const monthKey = (s: Service, d: Date) => `tadashi:use:${s}:${d.toISOString().slice(0, 7)}`;

/** Without Redis there is nothing to count with. Fine on a developer's machine, never on the deployed site. */
const uncounted = () => !redisConfigured() && !process.env.VERCEL;

export interface Receipt { /** What it really cost; what was reserved and not used is given back. */ settle: (o: { ok: boolean; status?: number | string; units?: number }) => Promise<void> }

/** Takes `units` from the budget, or throws OverBudget. The caller makes the call and settles it. */
export async function reserve(s: Billed, what: string, units: number, now = new Date()): Promise<Receipt> {
  if (uncounted()) return { settle: async () => {} };
  const day = dayKey(s, now), month = monthKey(s, now);
  const b = budgetOf(s);
  let used: number[];
  try {
    used = await usageStore.add([{ key: day, fields: { units } }, { key: month, fields: { units } }]);
  } catch {
    throw new OverBudget(s, "no-count");
  }
  const why = used[0] > b.day ? "day" : used[1] > b.month ? "month" : null;
  if (why) {
    await usageStore.add([{ key: day, fields: { units: -units, blocked: 1 } }, { key: month, fields: { units: -units, blocked: 1 } }]).catch(() => {});
    throw new OverBudget(s, why);
  }
  return {
    settle: async ({ ok, status, units: real }) => {
      const change = (ok ? real ?? units : 0) - units;
      const fields: Record<string, number> = { calls: 1, [ok ? "ok" : `fail ${status ?? "network"}`]: 1, [`what ${what}`]: 1, ...(change ? { units: change } : {}) };
      await usageStore.add([{ key: day, fields }, { key: month, fields }]).catch(() => {});
    },
  };
}

/** One billed HTTP call: reserved, made, settled. A refused or failed call costs nothing. */
export async function spend(s: Billed, what: string, units: number, call: () => Promise<Response>): Promise<Response> {
  const receipt = await reserve(s, what, units);
  let res: Response;
  try {
    res = await call();
  } catch (err) {
    await receipt.settle({ ok: false });
    throw err;
  }
  await receipt.settle({ ok: res.ok, status: res.status });
  return res;
}

// Free services: counted in this server's memory and written every few seconds. A server that is switched off in between
// can lose its last few, so these are close, not exact. Except the payment facilitator: its calls are few, its free plan
// is small, and a payment's last call is often the last thing a server does, so each one is written at once.
const AT_ONCE = new Set<Service>(["x402"]);
const g = globalThis as unknown as { __tally?: { at: number; n: number; by: Map<Service, Record<string, number>> } };
export async function tally(s: Service, what: string, status: number | string): Promise<void> {
  if (!redisConfigured()) return;
  // The first one of each server is written at once, so a service that is hardly used shows up too.
  const t = (g.__tally ??= { at: 0, n: 0, by: new Map() });
  const f = t.by.get(s) ?? {};
  for (const k of ["calls", typeof status === "number" && status < 400 ? "ok" : `fail ${status}`, `what ${what}`]) f[k] = (f[k] ?? 0) + 1;
  t.by.set(s, f);
  t.n++;
  if (!AT_ONCE.has(s) && t.n < 25 && Date.now() - t.at < 5_000) return;
  g.__tally = { at: Date.now(), n: 0, by: new Map() };
  const now = new Date();
  await usageStore.add([...t.by].flatMap(([svc, fields]) => [{ key: dayKey(svc, now), fields }, { key: monthKey(svc, now), fields }])).catch(() => {});
}

export interface BudgetState { service: Billed; unit: string; today: number; dayBudget: number; month: number; monthBudget: number; percent: number; blocked: number }
export async function budgetStates(now = new Date()): Promise<BudgetState[]> {
  return Promise.all(BILLED.map(async (service) => {
    const b = budgetOf(service);
    const [d, m] = await Promise.all([usageStore.read(dayKey(service, now)), usageStore.read(monthKey(service, now))]);
    const today = d.units ?? 0, month = m.units ?? 0;
    return { service, unit: b.unit, today, dayBudget: b.day, month, monthBudget: b.month, percent: Math.round(100 * Math.max(today / b.day, month / b.month)), blocked: d.blocked ?? 0 };
  }));
}

/**
 * What CoinGecko says was spent, next to what Tadashi counted. Its limit is per ACCOUNT, across every key of it, so a
 * gap between the account and this key is someone else's use, and a gap between this key and our count is a leak.
 */
export interface ProviderReport { at: string; plan: string; accountCredit: number; accountUsed: number; keyUsed: number; counted: number }
const REPORTS = "tadashi:use:coingecko:reports";
export async function recordCoingeckoReport(now = new Date()): Promise<ProviderReport | null> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return null;
  const res = await spend("coingecko", "key", 1, () => fetch("https://pro-api.coingecko.com/api/v3/key", { headers: { "x-cg-pro-api-key": key }, cache: "no-store", signal: AbortSignal.timeout(8000) }));
  if (!res.ok) return null;
  const b = (await res.json()) as Record<string, unknown>;
  const num = (k: string) => (typeof b[k] === "number" ? (b[k] as number) : 0);
  const report: ProviderReport = {
    at: now.toISOString(), plan: String(b.plan ?? "?"), accountCredit: num("monthly_call_credit"), accountUsed: num("current_total_monthly_calls"),
    keyUsed: num("api_key_current_total_monthly_calls"), counted: (await usageStore.read(monthKey("coingecko", now))).units ?? 0,
  };
  await usageStore.keepReport(REPORTS, JSON.stringify(report), 24 * 31);
  return report;
}
