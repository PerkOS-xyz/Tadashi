import "server-only";
// The real stock's price, kept in Redis by a cron that runs every minute while the US exchange is open. Pages, Aun and
// the check only read Redis: calls to the providers stay fixed (one run a minute) whatever the traffic.
// Failover: sources in order (lib/stock-price/sources.ts); each next one is asked only for what the previous couldn't
// price. A source that refuses (401, 403, 429) is paused for 10 minutes for every server instance.
import { marketState } from "@/lib/market/nyse";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { kv } from "@/lib/stores/redis";
import { Refused, SOURCES, type Quote, type StockPriceSource } from "@/lib/stock-price/sources";

export const MAX_AGE_MS = 2 * 60_000; // an older price isn't "now"
const PAUSE_S = 600;
const KEY = (ticker: string) => `tadashi:stock:price:${ticker}`;
const PAUSE = (source: string) => `tadashi:stock:pause:${source}`;
const STATUS = "tadashi:stock:status";

export interface LivePrice { priceUsd: number; at: number; source: string }

export const stockPriceConfigured = (sources: StockPriceSource[] = SOURCES) => sources.some((s) => s.configured());

/** The real stock's price now, or null: the exchange is closed, no source is set, or the kept price is too old. */
export async function livePrice(ticker: string, now: Date): Promise<LivePrice | null> {
  if (marketState(now).status !== "open") return null;
  const raw = await kv.get(KEY(ticker)).catch(() => null);
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as LivePrice;
    return now.getTime() - p.at <= MAX_AGE_MS + 60_000 ? p : null; // + the minute between cron runs
  } catch { return null; }
}

export interface RunResult { ran: boolean; reason?: string; priced: number; bySource: Record<string, number>; paused: string[]; errors: string[] }

/** One cron run. */
export async function refreshStockPrices(now: Date, sources: StockPriceSource[] = SOURCES): Promise<RunResult> {
  const result: RunResult = { ran: false, priced: 0, bySource: {}, paused: [], errors: [] };
  if (marketState(now).status !== "open") return { ...result, reason: "market-closed" };
  const usable = sources.filter((s) => s.configured());
  if (!usable.length) return { ...result, reason: "no-source" };
  result.ran = true;
  let missing = SOLANA_STOCKS.map((s) => s.ticker);
  for (const source of usable) {
    if (!missing.length) break;
    if (await kv.get(PAUSE(source.name)).catch(() => null)) { result.paused.push(source.name); continue; }
    let got: Map<string, Quote>;
    try {
      got = await source.prices(missing);
    } catch (err) {
      if (err instanceof Refused) {
        await kv.set(PAUSE(source.name), String(err.status), PAUSE_S).catch(() => {});
        result.paused.push(source.name);
      }
      result.errors.push(`${source.name}: ${(err as Error).message}`);
      continue;
    }
    for (const [ticker, q] of got) {
      if (!missing.includes(ticker) || now.getTime() - q.at > MAX_AGE_MS) continue; // too old: the next source tries it
      await kv.set(KEY(ticker), JSON.stringify({ priceUsd: q.price, at: q.at, source: source.name } satisfies LivePrice), 86_400);
      result.bySource[source.name] = (result.bySource[source.name] ?? 0) + 1;
      result.priced++;
      missing = missing.filter((t) => t !== ticker);
    }
  }
  await kv.set(STATUS, JSON.stringify({ at: now.getTime(), ...result }), 86_400).catch(() => {});
  return result;
}

/** The last run, for the health check. */
export async function lastStockPriceRun(): Promise<(RunResult & { at: number }) | null> {
  const raw = await kv.get(STATUS).catch(() => null);
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}
