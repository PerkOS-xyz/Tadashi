import "server-only";
// The check as the paid API gives it: the same rules as the page (lib/check.ts), built only from what Tadashi reads
// itself. Which tokens exist comes from Tadashi's registry, the rules from each mint on Solana, the price from a
// Jupiter quote without Tadashi's buy fee, and the estimated close from Tadashi's own samples (lib/api/close.ts).
// Nothing here comes from CoinGecko: its licence doesn't allow passing its data on.
import { jupiterPlainQuotes } from "@/lib/adapters/jupiter";
import { solanaRpc } from "@/lib/adapters/solana-rpc";
import { closeFromSamples, type CloseRecord, type OwnClose } from "@/lib/api/close";
import { ApiError } from "@/lib/api/gate";
import type { MintControls, SwapQuote } from "@/lib/core/types";
import { dataChecks, type Flag } from "@/lib/guard";
import type { Lang } from "@/lib/i18n";
import { marketState, nextOpen, nyDate } from "@/lib/market/nyse";
import { SOLANA_STOCKS, type RegistryStock } from "@/lib/registry/solana-versions";
import type { Pace } from "@/lib/shared-cache";
import { kv, redisStore } from "@/lib/stores/redis";
import { buyFact, issuerFact, priceFact, summaryState, verdictText, type Summary } from "@/lib/summary";

export type BlockReason = "issuer-approval" | "paused" | "rules-unread" | "quote-unavailable" | "no-route";

export interface ApiToken {
  mint: string;
  symbol: string;
  issuer: string;
  /** Can a normal wallet buy it right now, for this amount? */
  canBuy: boolean;
  reason: BlockReason | null;
  /** What the mint lets the issuer do. Null when the mint could not be read: never taken for "nothing". */
  issuerCan: { freeze: boolean; pause: boolean; moveOutOfWallet: boolean } | null;
  rules: { newHoldersStartFrozen: boolean; transfersPaused: boolean; transferHook: boolean } | null;
  /** How much of the real stock one token is: one share, by every covered issuer's design; and the dividend adjustment read on the mint. */
  tracks: Tracks;
  quote: { shares: number; costPerShareUsd: number; priceImpactPct: number | null; route: string[]; feeBps: number | null } | null;
  gapVsEstimatedClosePct: number | null;
  flags: Flag[];
}

export interface ApiCheckData {
  ticker: string;
  name: string;
  amountUsd: number;
  asOf: string;
  market: "open" | "closed";
  lastClose: string;
  nextOpen: string;
  estimatedClose: OwnClose | null;
  tokens: ApiToken[];
  lowest: { mint: string; symbol: string; issuer: string; costPerShareUsd: number; gapVsEstimatedClosePct: number | null } | null;
  /** The most a buyable token costs over the lowest one, for this amount. */
  spreadUsd: number | null;
  summary: Summary;
}

export interface Tracks {
  sharesPerToken: 1;
  /** The issuer's balance multiplier in force (1.0028 = dividends have added 0.28% to balances). Null without one, or when the mint could not be read. */
  balanceMultiplier: number | null;
}
export const tracksOf = (c: MintControls | null): Tracks => ({ sharesPerToken: 1, balanceMultiplier: c?.balanceMultiplier ?? null });

export const issuerPowers = (c: MintControls | null) => (c ? { freeze: c.canFreeze, pause: c.canPause, moveOutOfWallet: c.canMoveAnyBalance } : null);
export const mintRules = (c: MintControls | null) => (c ? { newHoldersStartFrozen: c.frozenByDefault, transfersPaused: c.paused, transferHook: c.transferHookActive } : null);

/** One token of the check. The order of the rules is the page's: the issuer's block first, then an unread mint, then the quote. */
export function judgeToken(v: { mint: string; symbol: string; issuer: string }, quote: SwapQuote, controls: MintControls | null, closeUsd: number | null): ApiToken {
  const blocked: BlockReason | null = controls?.frozenByDefault ? "issuer-approval" : controls?.paused ? "paused" : controls === null ? "rules-unread" : null;
  const quoted = quote.available && quote.shares != null && quote.costPerShareUsd != null && quote.costPerShareUsd > 0;
  const canBuy = !blocked && quoted;
  const reason: BlockReason | null = canBuy ? null : (blocked ?? (quote.reason === "error" ? "quote-unavailable" : "no-route"));
  return {
    mint: v.mint,
    symbol: v.symbol,
    issuer: v.issuer,
    canBuy,
    reason,
    issuerCan: issuerPowers(controls),
    rules: mintRules(controls),
    tracks: tracksOf(controls),
    quote: canBuy ? { shares: quote.shares as number, costPerShareUsd: quote.costPerShareUsd as number, priceImpactPct: quote.priceImpactPct, route: quote.route, feeBps: quote.feeBps ?? null } : null,
    gapVsEstimatedClosePct: canBuy && closeUsd ? ((quote.costPerShareUsd as number) / closeUsd - 1) * 100 : null,
    flags: [],
  };
}

const WHY: Record<BlockReason, NonNullable<Summary["tokens"][number]["why"]>> = { "issuer-approval": "approval", "paused": "paused", "rules-unread": "rules", "quote-unavailable": "error", "no-route": "no-route" };

/** Puts the judged tokens together: the lowest price, the spread, Tadashi's data flags, and the summary the sentences are written from. */
export function assembleCheck(stock: Pick<RegistryStock, "ticker" | "name">, amountUsd: number, tokens: ApiToken[], close: OwnClose | null, now: Date): ApiCheckData {
  const market = marketState(now);
  const buyable = tokens.filter((t) => t.canBuy && t.quote);
  const lowest = buyable.reduce<ApiToken | null>((b, t) => (!b || t.quote!.costPerShareUsd < b.quote!.costPerShareUsd ? t : b), null);
  const spreadUsd = lowest && buyable.length > 1 ? amountUsd * (Math.max(...buyable.map((t) => t.quote!.costPerShareUsd)) / lowest.quote!.costPerShareUsd - 1) : null;
  // Tadashi's own data checks. The "listed price" check needs a listed price from a data provider, so it doesn't run here.
  const guard = dataChecks(
    tokens.map((t) => ({ mint: t.mint, priceUsd: null, costGapPct: t.gapVsEstimatedClosePct, quote: { available: t.canBuy, costPerShareUsd: t.quote?.costPerShareUsd ?? null, priceImpactPct: t.quote?.priceImpactPct ?? null } })),
    market.status,
  );
  const flagged = tokens.map((t) => ({ ...t, flags: guard.flags[t.mint] ?? [] }));
  const summary: Summary = {
    ticker: stock.ticker,
    name: stock.name,
    amountUsd,
    closed: market.status === "closed",
    tokens: flagged.map((t) => ({
      issuer: t.issuer,
      symbol: t.symbol,
      buyable: t.canBuy,
      why: t.reason ? WHY[t.reason] : null,
      powers: t.issuerCan ? { freeze: t.issuerCan.freeze, pause: t.issuerCan.pause, move: t.issuerCan.moveOutOfWallet } : null,
    })),
    best: lowest ? { issuer: lowest.issuer, symbol: lowest.symbol, costPerShareUsd: lowest.quote!.costPerShareUsd, gapPct: lowest.gapVsEstimatedClosePct } : null,
    spreadUsd,
  };
  return {
    ticker: stock.ticker,
    name: stock.name,
    amountUsd,
    asOf: now.toISOString(),
    market: market.status,
    lastClose: market.lastClose.toISOString(),
    nextOpen: nextOpen(now).toISOString(),
    estimatedClose: close,
    tokens: flagged,
    lowest: lowest ? { mint: lowest.mint, symbol: lowest.symbol, issuer: lowest.issuer, costPerShareUsd: lowest.quote!.costPerShareUsd, gapVsEstimatedClosePct: lowest.gapVsEstimatedClosePct } : null,
    spreadUsd,
    summary,
  };
}

// One day's samples are read from Redis once and kept five minutes on this instance: a past close doesn't change.
const g = globalThis as unknown as { __closeDays?: Map<string, { at: number; records: CloseRecord[] }> };
async function closeRecords(day: string): Promise<CloseRecord[]> {
  const seen: Map<string, { at: number; records: CloseRecord[] }> = (g.__closeDays ??= new Map());
  const hit = seen.get(day);
  if (hit && Date.now() - hit.at < 300_000) return hit.records;
  const records = (await redisStore.read(day)) as CloseRecord[];
  if (seen.size > 10) seen.clear();
  // An empty day is not remembered: the samples may arrive a minute later.
  if (records.length) seen.set(day, { at: Date.now(), records });
  return records;
}

export async function ownClose(ticker: string, now: Date): Promise<OwnClose | null> {
  const { lastClose } = marketState(now);
  const records = await closeRecords(nyDate(lastClose)).catch(() => [] as CloseRecord[]);
  return closeFromSamples(records, ticker, lastClose.toISOString());
}

export const stockOf = (ticker: string) => SOLANA_STOCKS.find((s) => s.ticker === ticker.toUpperCase());

/** The check, computed now. Null for a stock Tadashi doesn't cover. */
export async function getApiCheck(ticker: string, amountUsd: number, now: Date, pace: Pace = "live"): Promise<ApiCheckData | null> {
  const stock = stockOf(ticker);
  if (!stock) return null;
  const close = await ownClose(stock.ticker, now);
  const times: string[] = [];
  const tokens = await Promise.all(
    stock.versions.map(async (v) => {
      const [quote, controls] = await Promise.all([
        jupiterPlainQuotes.quoteUsdc(v.mint, amountUsd, pace).catch(
          (): SwapQuote => ({ mint: v.mint, amountUsd, available: false, shares: null, costPerShareUsd: null, priceImpactPct: null, route: [], reason: "error" }),
        ),
        solanaRpc.controls(v.mint).catch(() => null),
      ]);
      if (quote.quotedAt) times.push(quote.quotedAt);
      return judgeToken(v, quote, controls, close?.priceUsd ?? null);
    }),
  );
  const data = assembleCheck(stock, amountUsd, tokens, close, now);
  // A saved copy says the time of its oldest price, not the time it was asked for.
  return pace === "saved" && times.length ? { ...data, asOf: times.sort()[0] } : data;
}

/** New checks Tadashi computes per minute for the whole API. Repeats inside CACHE_SECONDS don't use it. Raise it with a bigger Jupiter plan. */
const FRESH_PER_MINUTE = Math.max(1, Number(process.env.API_FRESH_PER_MINUTE) || 20);
export const CACHE_SECONDS = 30;

/**
 * The check for the API: a recent one if there is one (same stock and amount, up to CACHE_SECONDS old), a new one otherwise.
 * New ones share a per-minute budget, so the API can never use up the Jupiter and Solana capacity the web page needs.
 */
export async function cachedApiCheck(ticker: string, amountUsd: number, now: Date): Promise<{ data: ApiCheckData; cached: boolean } | null> {
  const stock = stockOf(ticker);
  if (!stock) return null;
  const key = `tadashi:api:check:${stock.ticker}:${amountUsd}`;
  const hit = await kv.get(key).catch(() => null);
  if (hit) return { data: JSON.parse(hit) as ApiCheckData, cached: true };
  const minute = Math.floor(now.getTime() / 60_000);
  if ((await kv.incr(`tadashi:api:fresh:${minute}`, 120)) > FRESH_PER_MINUTE) throw new ApiError("busy", undefined, 60 - now.getUTCSeconds());
  const data = await getApiCheck(stock.ticker, amountUsd, now);
  if (!data) return null;
  // An answer with something unread or unquoted is not kept: the next call should try again.
  if (!data.tokens.some((t) => t.reason === "rules-unread" || t.reason === "quote-unavailable")) await kv.set(key, JSON.stringify(data), CACHE_SECONDS).catch(() => {});
  return { data, cached: false };
}

/** The response body: the data plus the answer in words, in the language asked for. */
export function renderCheck(data: ApiCheckData, lang: Lang, cached: boolean) {
  const { summary, ...rest } = data;
  return {
    ...rest,
    cached,
    answer: {
      state: summaryState(summary),
      lang,
      verdict: verdictText(lang, summary),
      canBuy: buyFact(lang, summary),
      issuerCan: issuerFact(lang, summary),
      price: priceFact(lang, summary),
    },
    page: `https://www.tadashi.app/${lang}/s/${data.ticker}?amount=${data.amountUsd}`,
    sources: ["tadashi-registry", "solana-rpc", "jupiter-swap-v2", "tadashi-close-samples"],
    disclaimer: "Facts read at the time shown, not investment advice. The token's terms are set by its issuer.",
  };
}
