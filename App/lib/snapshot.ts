import "server-only";
// Builds a StockSnapshot from any TokenizedStockSource.
import type { StockSnapshot, TokenizedStockSource } from "@/lib/core/types";
import { marketState } from "@/lib/market/nyse";

const MIN_VOLUME_USD = 50_000; // versions below this are treated as not tradable
const MAX_SAMPLE = 6; // most-traded versions used for the close median

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export async function getStockSnapshot(source: TokenizedStockSource, rwaId: string, now: Date): Promise<StockSnapshot> {
  const { name, symbol, versions } = await source.listVersions(rwaId);
  const { status, lastClose } = marketState(now);
  const closeUnix = Math.floor(lastClose.getTime() / 1000);

  const sample = versions
    .filter((v) => (v.volume24hUsd ?? 0) >= MIN_VOLUME_USD)
    .sort((a, b) => (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0))
    .slice(0, MAX_SAMPLE);
  const closes = (await Promise.all(sample.map((v) => source.priceAt(v.coinId, closeUnix)))).filter(
    (p): p is number => p != null && p > 0,
  );
  const reference = closes.length
    ? { closeAt: lastClose.toISOString(), priceUsd: median(closes), method: "median-of-tokens-at-close" as const, sampleSize: closes.length }
    : null;

  const solanaVersions = versions
    .filter((v) => v.mint)
    .map((v) => ({
      ...v,
      tradable: (v.volume24hUsd ?? 0) >= MIN_VOLUME_USD,
      gapPct: reference && v.priceUsd ? (v.priceUsd / reference.priceUsd - 1) * 100 : null,
    }))
    .sort((a, b) => (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0));

  return { rwaId, name, symbol, market: status, reference, solanaVersions, source: "CoinGecko", asOf: now.toISOString() };
}
