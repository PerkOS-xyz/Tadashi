import "server-only";
// Jupiter adapters: Price API v3 (SolanaPriceSource) and Swap quote API (SwapQuoteSource). Free tier, no key.
import { cacheLife } from "next/cache";
import type { SolanaPriceSource, SwapQuote, SwapQuoteSource } from "@/lib/core/types";

const PRICE = "https://lite-api.jup.ag/price/v3";
const QUOTE = "https://lite-api.jup.ag/swap/v1/quote";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

interface JupPrice {
  usdPrice?: number;
  decimals?: number;
  liquidity?: number;
  scaledUiConfig?: { multiplier?: number; usdPricePrescaled?: number };
}

async function priceBatch(mints: string[]): Promise<Record<string, JupPrice | null>> {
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

/** Decimals and scaled-UI multiplier of a mint: needed to turn raw amounts into what a wallet shows. */
async function tokenUnits(mint: string): Promise<{ decimals: number; multiplier: number } | null> {
  "use cache";
  cacheLife("hours");
  const p = (await priceBatch([mint]))[mint];
  if (!p || p.decimals == null) return null;
  return { decimals: p.decimals, multiplier: p.scaledUiConfig?.multiplier ?? 1 };
}

async function quoteUsdc(mint: string, amountUsd: number): Promise<SwapQuote> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 30, expire: 120 });
  const base: SwapQuote = { mint, amountUsd, available: false, shares: null, costPerShareUsd: null, priceImpactPct: null, route: [] };
  try {
    const units = await tokenUnits(mint);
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
