import "server-only";
// Tadashi's fee on buys: a Jupiter referral fee (Swap V2). It is part of the all-in cost every quote shows,
// so the comparison stays honest. Jupiter keeps 20% of it and drops its own platform fee while it is on.
// TADASHI_REFERRAL_ACCOUNT: the referral account (created at referral.jup.ag by the treasury wallet), with a
// referral token account for USDC (the fee mint on USDC → stock buys). TADASHI_FEE_BPS: 50..255, default 50.
import { kv } from "@/lib/stores/redis";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function tadashiFee(): { account: string; bps: number } | null {
  const account = (process.env.TADASHI_REFERRAL_ACCOUNT ?? "").trim();
  if (!BASE58.test(account)) return null;
  const raw = Number(process.env.TADASHI_FEE_BPS ?? 50);
  const bps = Math.round(Math.min(255, Math.max(50, Number.isFinite(raw) ? raw : 50)));
  return { account, bps };
}

const hourKey = () => new Date().toISOString().slice(0, 13);

/** Jupiter rejected the referral account (not initialized, wrong project): the buy goes on without the fee, and this is counted. */
export async function recordFeeFallback() {
  await kv.incr(`tadashi:fee:fallback:${hourKey()}`, 2 * 86_400).catch(() => {});
}

export async function feeFallbacksThisHour(): Promise<number> {
  return Number((await kv.get(`tadashi:fee:fallback:${hourKey()}`).catch(() => null)) ?? 0);
}
