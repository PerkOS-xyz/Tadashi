import "server-only";
// Jupiter adapters: Price API v3 (SolanaPriceSource) and Swap V2 order/execute (SwapQuoteSource). Swap V2 replaced Ultra
// (same request and response shapes) and is where the referral fee lives (lib/fees.ts).
// Base api.jup.ag (lite-api.jup.ag is being retired). JUPITER_API_KEY, when set, goes in x-api-key:
// keyless is 0.5 requests/s, the free key 1/s, paid plans 10/s and up (developers.jup.ag/portal).
import { cacheLife } from "next/cache";
import type { SolanaPriceSource, SwapQuote, SwapQuoteSource } from "@/lib/core/types";
import { mintUnits } from "@/lib/adapters/solana-rpc";
import { recordFeeFallback, tadashiFee } from "@/lib/fees";
import { tally } from "@/lib/meter";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { ration } from "@/lib/rate";
import { NotNow, shared, type Pace, type Policy } from "@/lib/shared-cache";
import { kv } from "@/lib/stores/redis";

const BASE = "https://api.jup.ag";
const PRICE = `${BASE}/price/v3`;

const headers = (extra: Record<string, string> = {}): Record<string, string> => {
  const key = process.env.JUPITER_API_KEY;
  return key ? { ...extra, "x-api-key": key } : extra;
};

/**
 * fetch with Jupiter's key, retrying rate limits (429) and server errors three times, with a growing backoff.
 * `may`, when given, is asked before every try: a retry is one more request, and under load retries are what multiply.
 */
async function jupFetch(url: string, init: RequestInit = {}, may?: () => Promise<boolean>): Promise<Response> {
  let res: Response | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (may && !(await may())) {
      if (res) return res;
      throw new NotNow("no quotes left right now");
    }
    res = await fetch(url, { ...init, cache: "no-store", headers: headers((init.headers as Record<string, string>) ?? {}) });
    await tally("jupiter", url.slice(BASE.length).split("?")[0], res.status);
    if (res.status !== 429 && res.status < 500) return res;
    if (attempt < 3) await new Promise((ok) => setTimeout(ok, 700 * (attempt + 1) + Math.random() * 500));
  }
  return res as Response;
}
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

interface JupPrice {
  usdPrice?: number;
  decimals?: number;
  liquidity?: number;
  scaledUiConfig?: { multiplier?: number; usdPricePrescaled?: number };
}

/** Cached for 30 seconds: the free tier has a per-minute limit, and a price this fresh is enough for a check. */
async function priceBatch(mints: string[]): Promise<Record<string, JupPrice | null>> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 30, expire: 300 });
  const res = await jupFetch(`${PRICE}?ids=${mints.join(",")}`);
  if (!res.ok) throw new Error(`Jupiter price ${res.status}`);
  return res.json();
}

const COVERED = SOLANA_STOCKS.flatMap((s) => s.versions.map((v) => v.mint));
const isCovered = new Set(COVERED);

/**
 * The prices of every token Tadashi covers, in one request for the whole app every 30 seconds (Redis), whatever the
 * traffic. If Jupiter refuses, the last ones are served for up to two minutes: never older, so a price shown is a price now.
 */
async function coveredPrices(): Promise<Record<string, JupPrice | null>> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  return shared(kv, "tadashi:jup:prices", { fresh: 30, keep: 120 }, async () => {
    const res = await jupFetch(`${PRICE}?ids=${COVERED.join(",")}`);
    if (!res.ok) throw new Error(`Jupiter price ${res.status}`);
    return res.json() as Promise<Record<string, JupPrice | null>>;
  });
}

/**
 * What traded in 24 hours, in dollars, of every token Tadashi covers: one request for the whole app every five minutes.
 * Jupiter's count includes its market makers, so it is not the same number CoinGecko gives. A token Jupiter has no
 * figure for is left out: unknown is not zero.
 */
export async function coveredVolumes(): Promise<Record<string, number>> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  return shared(kv, "tadashi:jup:volumes", { fresh: 300, keep: 1800, waitMs: 3000, retry: 120 }, async () => {
    const res = await jupFetch(`${BASE}/tokens/v2/search?query=${COVERED.join(",")}`);
    if (!res.ok) throw new Error(`Jupiter tokens ${res.status}`);
    const rows = (await res.json()) as { id: string; stats24h?: { buyVolume?: number; sellVolume?: number } }[];
    const out: Record<string, number> = {};
    for (const { id, stats24h: s } of rows) if (isCovered.has(id) && (s?.buyVolume != null || s?.sellVolume != null)) out[id] = (s.buyVolume ?? 0) + (s.sellVolume ?? 0);
    return out;
  });
}

export const jupiter: SolanaPriceSource = {
  name: "jupiter-price-v3",
  async prices(mints) {
    const out = new Map();
    for (let i = 0; i < mints.length; i += 50) {
      const chunk = mints.slice(i, i + 50);
      const data = chunk.every((m) => isCovered.has(m)) ? await coveredPrices() : await priceBatch(chunk);
      for (const mint of chunk) {
        const p = data[mint];
        out.set(mint, {
          usdPrice: p?.usdPrice ?? null,
          usdPricePrescaled: p?.scaledUiConfig?.usdPricePrescaled ?? null,
          multiplier: p?.scaledUiConfig?.multiplier ?? null,
          liquidityUsd: p?.liquidity ?? null,
        });
      }
    }
    return out;
  },
};

const SWAP = `${BASE}/swap/v2`;

interface SwapOrder {
  outAmount?: string;
  priceImpactPct?: string;
  router?: string;
  swapType?: string;
  feeBps?: number;
  feeMint?: string;
  referralAccount?: string | null;
  routePlan?: { swapInfo?: { label?: string } }[];
  transaction?: string | null;
  requestId?: string;
  errorMessage?: string;
  error?: string;
}

/**
 * A Jupiter Swap V2 order: AMM routes and RFQ market makers (JupiterZ). With a taker it also carries the transaction.
 * Carries Tadashi's fee when configured; `tadashiFeeBps` says whether it was applied (0 if Jupiter refused the account).
 * `withFee: false` asks for the order as Jupiter gives it to anyone, without Tadashi's fee (what the paid API reports).
 */
export async function swapOrder(mint: string, amountUsd: number, taker?: string, withFee = true, may?: () => Promise<boolean>): Promise<SwapOrder & { tadashiFeeBps: number }> {
  return order(USDC_MINT, mint, String(Math.round(amountUsd * 1e6)), taker, withFee, may);
}

/** Selling: `raw` base units of a stock token for USDC, for the holder's wallet to sign. Same fee and rules as buying. */
export async function sellOrder(mint: string, raw: bigint, taker: string): Promise<SwapOrder & { tadashiFeeBps: number }> {
  return order(mint, USDC_MINT, raw.toString(), taker, true);
}

async function order(inputMint: string, outputMint: string, raw: string, taker: string | undefined, withFee: boolean, may?: () => Promise<boolean>): Promise<SwapOrder & { tadashiFeeBps: number }> {
  const base = `${SWAP}/order?inputMint=${inputMint}&outputMint=${outputMint}&amount=${raw}${taker ? `&taker=${taker}` : ""}`;
  const fee = withFee ? tadashiFee() : null;
  const get = async (url: string) => {
    const res = await jupFetch(url, {}, may);
    // Rate limits and server errors are not "no route": throw so nothing wrong gets cached or shown as a fact.
    if (res.status === 429 || res.status >= 500) throw new Error(`Jupiter swap ${res.status}`);
    return (await res.json()) as SwapOrder;
  };
  if (fee) {
    const o = await get(`${base}&referralAccount=${fee.account}&referralFee=${fee.bps}`);
    if (!/referral/i.test(`${o.error ?? ""} ${o.errorMessage ?? ""}`)) {
      // Jupiter drops the fee without an error when the referral account has no token account for the fee mint (USDC here).
      if (o.outAmount && !o.referralAccount) await recordFeeFallback();
      return { ...o, tadashiFeeBps: o.referralAccount ? fee.bps : 0 };
    }
    await recordFeeFallback();
  }
  return { ...(await get(base)), tadashiFeeBps: 0 };
}

/**
 * What selling `raw` base units of a token for USDC would give right now, as Jupiter quotes it to anyone (no fee, no
 * transaction). Throws on rate limits and server errors: those are not "no route".
 */
export async function sellQuote(mint: string, raw: bigint): Promise<{ available: boolean; usdc: number | null; priceImpactPct: number | null; route: string[] }> {
  const res = await jupFetch(`${SWAP}/order?inputMint=${mint}&outputMint=${USDC_MINT}&amount=${raw.toString()}`);
  if (res.status === 429 || res.status >= 500) throw new Error(`Jupiter swap ${res.status}`);
  const o = (await res.json()) as SwapOrder;
  if (!o.outAmount) return { available: false, usdc: null, priceImpactPct: null, route: [] };
  return {
    available: true,
    usdc: Number(o.outAmount) / 1e6,
    priceImpactPct: o.priceImpactPct != null ? Math.abs(Number(o.priceImpactPct)) * 100 : null,
    route: [...new Set((o.routePlan ?? []).map((r) => r.swapInfo?.label).filter((l): l is string => Boolean(l)))],
  };
}

/** A token's name and symbol as Jupiter lists them (works for classic SPL tokens with Metaplex metadata too). */
export async function tokenLabel(mint: string): Promise<{ name: string | null; symbol: string | null } | null> {
  const res = await jupFetch(`${BASE}/tokens/v2/search?query=${mint}`);
  if (!res.ok) return null;
  const rows = (await res.json()) as { id?: string; name?: string; symbol?: string }[];
  const t = Array.isArray(rows) ? rows.find((r) => r.id === mint) : undefined;
  const clean = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 40) : null);
  return t ? { name: clean(t.name), symbol: clean(t.symbol) } : null;
}

/** Sends a signed Swap V2 transaction through Jupiter, which lands it (and co-signs RFQ fills). */
export async function swapExecute(signedTransaction: string, requestId: string): Promise<{ status?: string; signature?: string; error?: string; code?: number }> {
  // Not retried: executing twice must never happen. Jupiter dedupes by requestId, but one call is the rule.
  const res = await fetch(`${SWAP}/execute`, {
    method: "POST",
    headers: headers({ "content-type": "application/json" }),
    cache: "no-store",
    body: JSON.stringify({ signedTransaction, requestId }),
  });
  await tally("jupiter", "/swap/v2/execute", res.status);
  return res.json();
}

// One quote per token and amount every 30 seconds for the whole app, however many people look. A visit that repeats itself
// is served the last one for ten minutes (lib/visitor.ts). New quotes share a ration, sized to Jupiter's free key (1 request a
// second, and a little more in a burst): past it, pages keep the last quote or say there is none right now. Buying asks again.
const QUOTE: Policy = { fresh: 30, keep: 120, saved: 600, waitMs: 6000 };
const num = (name: string, fallback: number) => { const n = Number(process.env[name]); return Number.isFinite(n) && n > 0 ? n : fallback; };
const QUOTES_PER_10S = Math.ceil(num("WEB_QUOTES_PER_MINUTE", 90) / 6);
const webMay = () => ration("quotes", QUOTES_PER_10S, 10);
/** What programs reading pages may use of it, so they never take what people need. */
const SAVED_QUOTES_PER_MINUTE = num("WEB_SAVED_QUOTES_PER_MINUTE", 12);

const cachedQuote = (mint: string, amountUsd: number, withFee: boolean, pace: Pace) =>
  shared(kv, `tadashi:jup:quote:${withFee ? "web" : "plain"}:${mint}:${amountUsd}`, QUOTE, async () => {
    if (pace === "saved" && !(await ration("quotes-saved", SAVED_QUOTES_PER_MINUTE))) throw new NotNow("no quotes left this minute for automatic visits");
    // The paid API has its own ration (lib/api/check.ts): the web can't use it up, nor the other way round.
    return buildQuote(mint, amountUsd, withFee, withFee ? webMay : undefined);
  }, undefined, pace);

const quoteUsdc = (mint: string, amountUsd: number, pace: Pace = "live") => cachedQuote(mint, amountUsd, true, pace);
/** The same quote without Tadashi's buy fee: what the buyer pays through Jupiter anywhere else. For the paid API. */
const quoteUsdcPlain = (mint: string, amountUsd: number, pace: Pace = "live") => cachedQuote(mint, amountUsd, false, pace);

async function buildQuote(mint: string, amountUsd: number, withFee: boolean, may?: () => Promise<boolean>): Promise<SwapQuote> {
  const base: SwapQuote = { mint, amountUsd, available: false, shares: null, costPerShareUsd: null, priceImpactPct: null, route: [], quotedAt: new Date().toISOString() };
  {
    const [units, q] = await Promise.all([mintUnits(mint), swapOrder(mint, amountUsd, undefined, withFee, may)]);
    if (!q.outAmount || !units) return { ...base, reason: q.outAmount ? "error" : "no-route" };
    const shares = (Number(q.outAmount) / 10 ** units.decimals) * units.multiplier;
    const labels = (q.routePlan ?? []).map((r) => r.swapInfo?.label).filter((l): l is string => Boolean(l));
    return {
      ...base,
      available: shares > 0,
      shares,
      costPerShareUsd: shares > 0 ? amountUsd / shares : null,
      priceImpactPct: q.priceImpactPct != null ? Math.abs(Number(q.priceImpactPct)) * 100 : null,
      route: q.swapType === "rfq" ? [`RFQ (${q.router ?? "market maker"})`] : [...new Set(labels)],
      feeBps: q.feeBps ?? null,
      tadashiFeeBps: q.tadashiFeeBps,
    };
  }
}

export const jupiterQuotes: SwapQuoteSource = { name: "jupiter-swap-v2", quoteUsdc };
export const jupiterPlainQuotes: SwapQuoteSource = { name: "jupiter-swap-v2", quoteUsdc: quoteUsdcPlain };

/** For the health check: one price lookup (wrapped SOL), not cached. */
export async function jupiterPing(): Promise<{ ok: boolean; status: number; keyed: boolean }> {
  const res = await jupFetch(`${PRICE}?ids=So11111111111111111111111111111111111111112`);
  return { ok: res.ok, status: res.status, keyed: Boolean(process.env.JUPITER_API_KEY) };
}

/** A $10 USDC -> TSLAx order with Tadashi's fee: the fee bps Jupiter actually applied (0 = configured but not taken). */
export async function feeProbe(): Promise<number> {
  return (await swapOrder("Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", 10)).tadashiFeeBps;
}
