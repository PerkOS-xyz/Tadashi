import "server-only";
// Jupiter adapters: Price API v3 (SolanaPriceSource) and Swap quote API (SwapQuoteSource). Free tier, no key.
import { cacheLife } from "next/cache";
import type { SolanaPriceSource, SwapQuote, SwapQuoteSource } from "@/lib/core/types";
import { mintUnits } from "@/lib/adapters/solana-rpc";

const PRICE = "https://lite-api.jup.ag/price/v3";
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
  const res = await fetch(`${PRICE}?ids=${mints.join(",")}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Jupiter price ${res.status}`);
  return res.json();
}

export const jupiter: SolanaPriceSource = {
  name: "jupiter-price-v3",
  async prices(mints) {
    const out = new Map();
    for (let i = 0; i < mints.length; i += 50) {
      const chunk = mints.slice(i, i + 50);
      const data = await priceBatch(chunk);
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

const ULTRA = "https://lite-api.jup.ag/ultra/v1";

interface UltraOrder {
  outAmount?: string;
  priceImpactPct?: string;
  router?: string;
  swapType?: string;
  feeBps?: number;
  routePlan?: { swapInfo?: { label?: string } }[];
  transaction?: string | null;
  requestId?: string;
  errorMessage?: string;
  error?: string;
}

/** A Jupiter Ultra order: AMM routes and RFQ market makers (JupiterZ). With a taker it also carries the transaction. */
export async function ultraOrder(mint: string, amountUsd: number, taker?: string): Promise<UltraOrder> {
  const raw = Math.round(amountUsd * 1e6);
  const t = taker ? `&taker=${taker}` : "";
  const res = await fetch(`${ULTRA}/order?inputMint=${USDC_MINT}&outputMint=${mint}&amount=${raw}${t}`, { cache: "no-store" });
  // Rate limits and server errors are not "no route": throw so nothing wrong gets cached or shown as a fact.
  if (res.status === 429 || res.status >= 500) throw new Error(`Jupiter Ultra ${res.status}`);
  return (await res.json()) as UltraOrder;
}

/** Sends a signed Ultra transaction through Jupiter, which lands it (and co-signs RFQ fills). */
export async function ultraExecute(signedTransaction: string, requestId: string): Promise<{ status?: string; signature?: string; error?: string; code?: number }> {
  const res = await fetch(`${ULTRA}/execute`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ signedTransaction, requestId }),
  });
  return res.json();
}

async function quoteUsdc(mint: string, amountUsd: number): Promise<SwapQuote> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  const base: SwapQuote = { mint, amountUsd, available: false, shares: null, costPerShareUsd: null, priceImpactPct: null, route: [] };
  {
    const [units, q] = await Promise.all([mintUnits(mint), ultraOrder(mint, amountUsd)]);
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
    };
  }
}

export const jupiterQuotes: SwapQuoteSource = { name: "jupiter-ultra", quoteUsdc };
