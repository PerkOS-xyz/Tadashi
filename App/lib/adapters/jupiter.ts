import "server-only";
// Jupiter adapters: Price API v3 (SolanaPriceSource) and Swap quote API (SwapQuoteSource). Free tier, no key.
import { cacheLife } from "next/cache";
import type { SolanaPriceSource, SwapQuote, SwapQuoteSource } from "@/lib/core/types";
import { mintUnits } from "@/lib/adapters/solana-rpc";

const PRICE = "https://lite-api.jup.ag/price/v3";
const QUOTE = "https://lite-api.jup.ag/swap/v1/quote";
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

async function quoteUsdc(mint: string, amountUsd: number): Promise<SwapQuote> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  const base: SwapQuote = { mint, amountUsd, available: false, shares: null, costPerShareUsd: null, priceImpactPct: null, route: [] };
  try {
    const units = await mintUnits(mint);
    const raw = Math.round(amountUsd * 1e6);
    const res = await fetch(`${QUOTE}?inputMint=${USDC_MINT}&outputMint=${mint}&amount=${raw}&slippageBps=50`, { cache: "no-store" });
    const q = (await res.json()) as { outAmount?: string; priceImpactPct?: string; routePlan?: { swapInfo: { label: string } }[]; errorCode?: string };
    if (!q.outAmount || !units) return { ...base, reason: q.errorCode === "NO_ROUTES_FOUND" ? "no-route" : "error" };
    const shares = (Number(q.outAmount) / 10 ** units.decimals) * units.multiplier;
    return {
      ...base,
      available: shares > 0,
      shares,
      costPerShareUsd: shares > 0 ? amountUsd / shares : null,
      priceImpactPct: q.priceImpactPct != null ? Number(q.priceImpactPct) * 100 : null,
      route: [...new Set((q.routePlan ?? []).map((r) => r.swapInfo.label))],
    };
  } catch {
    return { ...base, reason: "error" };
  }
}

export const jupiterQuotes: SwapQuoteSource = { name: "jupiter-swap-v1", quoteUsdc };

/** A fresh (uncached) quote, returned as Jupiter's own object so it can be turned into a swap. */
export async function freshQuote(mint: string, amountUsd: number): Promise<Record<string, unknown> | null> {
  const raw = Math.round(amountUsd * 1e6);
  const res = await fetch(`${QUOTE}?inputMint=${USDC_MINT}&outputMint=${mint}&amount=${raw}&slippageBps=50`, { cache: "no-store" });
  const q = await res.json();
  return q?.outAmount ? q : null;
}

/** The unsigned swap transaction for a quote. The user's wallet signs it; Tadashi never holds keys or funds. */
export async function swapTransaction(quote: Record<string, unknown>, userPublicKey: string): Promise<string> {
  const res = await fetch("https://lite-api.jup.ag/swap/v1/swap", {
    method: "POST",
    headers: { "content-type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({
      quoteResponse: quote,
      userPublicKey,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: 1_000_000, priorityLevel: "medium" } },
    }),
  });
  const body = (await res.json()) as { swapTransaction?: string; error?: string };
  if (!body.swapTransaction) throw new Error(body.error ?? `Jupiter swap ${res.status}`);
  return body.swapTransaction;
}
