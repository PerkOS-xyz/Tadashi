import { shared } from "@/lib/shared-cache";
import "server-only";
// Health of everything Tadashi depends on. Read by /api/health, which a GitHub Action calls every 15 minutes:
// anything not "ok" fails that run and GitHub notifies the repo owner. Only status codes go out, never messages or secrets.
import { anchorBalance, anchorEnabled } from "@/lib/adapters/solana-memo";
import { coingeckoPing } from "@/lib/adapters/coingecko";
import { feeProbe, jupiterPing } from "@/lib/adapters/jupiter";
import { rpcRead } from "@/lib/adapters/solana-rpc";
import { treasuryWallet } from "@/lib/api/billing";
import { USDC_MAINNET } from "@/lib/api/pay";
import { feeFallbacksThisHour, tadashiFee } from "@/lib/fees";
import { budgetStates, OverBudget } from "@/lib/meter";
import { kv } from "@/lib/stores/redis";
import { marketState } from "@/lib/market/nyse";
import { ownFresh } from "@/lib/own-history";
import { lastStockPriceRun, stockPriceConfigured } from "@/lib/stock-price/store";

type Level = "ok" | "warn" | "down";
export interface Check { level: Level; code: string; ms: number; [k: string]: unknown }

const LOW_SOL = 0.01; // about 2,000 anchors left
const EMPTY_SOL = 0.0001;
const ERRORS_WARN_PER_HOUR = 20;
const COINGECKO_KEY_ENDS = "2026-12-31";
const OWN_FRESH_MS = 50 * 60_000; // the charts cron keeps a price every 15 minutes: three missed in a row

type Result = { level: Level; code: string; [k: string]: unknown };

async function timed(fn: () => Promise<Result>, timeoutMs = 6000): Promise<Check> {
  const t0 = Date.now();
  try {
    const r = await Promise.race([fn(), new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), timeoutMs))]);
    return { ...r, ms: Date.now() - t0 } as Check;
  } catch (e) {
    return { level: "down", code: e instanceof Error && e.message === "timeout" ? "timeout" : "error", ms: Date.now() - t0 };
  }
}

const hourKey = (d = new Date()) => d.toISOString().slice(0, 13);

/** Counts a server error for this hour and remembers which route it was (no message, no request data). */
export async function recordServerError(routePath: string, routeType: string) {
  await kv.incr(`tadashi:errors:${hourKey()}`, 2 * 86_400).catch(() => {});
  await kv.set("tadashi:errors:last", JSON.stringify({ at: new Date().toISOString(), routePath, routeType }), 7 * 86_400).catch(() => {});
}

/**
 * CoinGecko isn't answering. Everything it gives has a backup (Jupiter, GeckoTerminal, Tadashi's own prices), so that
 * alone is not a fault: it is one when the backup stopped too, and then there is nothing left to show.
 */
export function backedUp(why: string, own: { fresh: number; of: number }): Result {
  const working = own.fresh * 2 >= own.of;
  return { level: working ? "ok" : "down", code: working ? "on-backup" : why, why, backup: `${own.fresh}/${own.of}` };
}

/** Backups are made at 04:27 UTC and copied at 04:50: over 30 hours old means one was missed, here or on the way. */
export function backupState(newest: number, now: number): Result {
  if (!newest) return { level: "warn", code: "never-copied" };
  const hours = Math.floor((now / 1000 - newest) / 3600);
  return { level: hours >= 30 ? "warn" : "ok", code: hours >= 30 ? "old-copy" : "ok", hours };
}

export async function runHealth() {
  const rpc = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
  const [redis, coingecko, jupiter, solana, anchor, errors, fees, apiPayments, stockPrice, budgets, backup] = await Promise.all([
    timed(async () => {
      await kv.set("tadashi:health:ping", String(Date.now()), 120);
      return (await kv.get("tadashi:health:ping")) ? { level: "ok", code: "ok" } : { level: "down", code: "no-read" };
    }),
    timed(async () => {
      const daysLeft = Math.ceil((Date.parse(`${COINGECKO_KEY_ENDS}T23:59:59Z`) - Date.now()) / 86_400_000);
      // One ping every 5 minutes for the whole app: health is read by monitors and the smoke test often.
      const code = !process.env.COINGECKO_API_KEY ? "no-key" : await shared(kv, "tadashi:cg:ping", { fresh: 300, keep: 600, waitMs: 3000 }, coingeckoPing)
        .then((status) => (status === 200 ? "ok" : `http-${status}`), (e) => (e instanceof OverBudget ? "our-budget" : "error"));
      if (code === "ok") return { level: "ok", code, daysLeft };
      return { ...backedUp(code, await ownFresh(OWN_FRESH_MS)), daysLeft };
    }),
    timed(async () => {
      const r = await jupiterPing();
      return { level: r.ok ? (r.keyed ? "ok" : "warn") : "down", code: r.ok ? (r.keyed ? "ok" : "no-key") : `http-${r.status}`, keyed: r.keyed };
    }),
    timed(async () => {
      const res = await fetch(rpc, { method: "POST", headers: { "content-type": "application/json" }, cache: "no-store", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getSlot" }) });
      const slot = res.ok ? (await res.json())?.result : null;
      return slot ? { level: "ok", code: "ok" } : { level: "down", code: `http-${res.status}` };
    }),
    timed(async () => {
      if (!anchorEnabled()) return { level: "warn", code: "off" };
      const b = await anchorBalance();
      if (!b) return { level: "warn", code: "off" };
      const sol = Math.round(b.sol * 1e6) / 1e6;
      const base = { network: b.network, address: b.address, sol };
      if (b.network !== "mainnet") return { level: "warn", code: "devnet", ...base };
      if (b.sol < EMPTY_SOL) return { level: "down", code: "empty", ...base };
      if (b.sol < LOW_SOL) return { level: "warn", code: "low-balance", ...base };
      return { level: "ok", code: "ok", ...base };
    }),
    timed(async () => {
      const [now, prev, last] = await Promise.all([
        kv.get(`tadashi:errors:${hourKey()}`),
        kv.get(`tadashi:errors:${hourKey(new Date(Date.now() - 3_600_000))}`),
        kv.get("tadashi:errors:last"),
      ]);
      const lastHour = Number(now ?? 0);
      const parsed = last ? (JSON.parse(last) as { at: string; routePath: string }) : null;
      return { level: lastHour >= ERRORS_WARN_PER_HOUR ? "warn" : "ok", code: lastHour >= ERRORS_WARN_PER_HOUR ? "many-errors" : "ok", thisHour: lastHour, previousHour: Number(prev ?? 0), last: parsed };
    }),
    // Tadashi's fee on buys: off means no income; "not-applied" means Jupiter is not taking it right now; "refused" means Jupiter rejected the referral account and buys went through without it.
    timed(async () => {
      const fee = tadashiFee();
      if (!fee) return { level: "warn", code: "off" };
      // A live order says whether Jupiter takes the fee (it silently drops it if the USDC referral token account is missing).
      if ((await feeProbe()) === 0) return { level: "warn", code: "not-applied", bps: fee.bps };
      const refused = await feeFallbacksThisHour();
      return refused > 0 ? { level: "warn", code: "refused", bps: fee.bps, refused } : { level: "ok", code: "ok", bps: fee.bps };
    }),
    // Paying for an API plan in USDC. "off" is not a fault (plans are then switched on by hand); a treasury wallet
    // without a USDC account is one, because a wallet can't send it USDC from a Solana Pay link.
    timed(async () => {
      const treasury = treasuryWallet();
      if (!treasury) return { level: "ok", code: "off" };
      // Without a USDC account on the treasury, a Solana Pay link can't send it USDC. Anyone sending it a first USDC creates it.
      const accounts = await rpcRead<{ value?: unknown[] }>("getTokenAccountsByOwner", [treasury, { mint: USDC_MAINNET }, { encoding: "jsonParsed" }]);
      return accounts?.value?.length ? { level: "ok", code: "ok" } : { level: "warn", code: "no-usdc-account" };
    }),
    // The real stock's price (cron every minute while the exchange is open). "off" without a key is not a fault.
    timed(async () => {
      if (!stockPriceConfigured()) return { level: "ok", code: "off" };
      if (marketState(new Date()).status !== "open") return { level: "ok", code: "market-closed" };
      const run = await lastStockPriceRun();
      if (!run || Date.now() - run.at > 5 * 60_000) return { level: "warn", code: "not-running" };
      const sources = Object.keys(run.bySource);
      if (!run.priced) return { level: "down", code: "no-price", paused: run.paused };
      return { level: run.paused.length ? "warn" : "ok", code: run.paused.length ? "failover" : "ok", sources, paused: run.paused };
    }),
    // What the billed services used of their budget (lib/meter.ts): a warning at 80%, before anything is cut.
    timed(async () => {
      const used = Object.fromEntries((await budgetStates()).map((b) => [b.service, { percent: b.percent, blocked: b.blocked }]));
      const worst = Math.max(...Object.values(used).map((u) => u.percent));
      const cut = Object.values(used).some((u) => u.blocked > 0);
      return { level: cut || worst >= 80 ? "warn" : "ok", code: cut ? "cut" : worst >= 80 ? "near-limit" : "ok", used };
    }),
    // The daily backup of this Redis, copied to a second server: the server notes the date of the newest one copied.
    timed(async () => backupState(Number((await kv.get("tadashi:backup:offsite")) ?? 0), Date.now())),
  ]);
  const checks = { redis, coingecko, jupiter, solana, anchor, errors, fees, apiPayments, stockPrice, budgets, backup };
  const levels = Object.values(checks).map((c) => c.level);
  const status: Level = levels.includes("down") ? "down" : levels.includes("warn") ? "warn" : "ok";
  return { status, at: new Date().toISOString(), checks };
}
