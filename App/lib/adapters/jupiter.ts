import "server-only";
// Jupiter Price API v3 adapter for SolanaPriceSource. Free tier, no key.
import type { SolanaPriceSource } from "@/lib/core/types";

const BASE = "https://lite-api.jup.ag/price/v3";

interface JupPrice {
  usdPrice?: number;
  liquidity?: number;
  scaledUiConfig?: { multiplier?: number; usdPricePrescaled?: number };
}

export const jupiter: SolanaPriceSource = {
  name: "jupiter-price-v3",
  async prices(mints) {
    const out = new Map();
    for (let i = 0; i < mints.length; i += 50) {
      const chunk = mints.slice(i, i + 50);
      const res = await fetch(`${BASE}?ids=${chunk.join(",")}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Jupiter ${res.status}`);
      const data = (await res.json()) as Record<string, JupPrice | null>;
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
