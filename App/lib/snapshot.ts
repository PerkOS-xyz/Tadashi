import "server-only";
// Builds a StockSnapshot from any TokenizedStockSource.
import { cacheLife } from "next/cache";
import { coveredVolumes, jupiter } from "@/lib/adapters/jupiter";
import { ownClose } from "@/lib/api/check";
import type { CloseReference, StockSnapshot, TokenizedStockSource } from "@/lib/core/types";
import type { RegistryStock } from "@/lib/registry/solana-versions";
import { marketState } from "@/lib/market/nyse";
import { STOCK_SOURCES } from "@/lib/sources";

const MIN_VOLUME_USD = 50_000; // versions below this are treated as not tradable
const MAX_SAMPLE = 6; // most-traded versions used for the close median

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * The close reference is computed once per close and then kept: a past close never changes,
 * so the number a user sees doesn't move with today's volume ranking.
 */
async function closeReference(sourceName: string, rwaId: string, closeUnix: number): Promise<CloseReference | null> {
  "use cache";
  cacheLife("max");
  const source = STOCK_SOURCES[sourceName];
  const { versions } = await source.listVersions(rwaId);
  const sample = versions
    .filter((v) => (v.volume24hUsd ?? 0) >= MIN_VOLUME_USD)
    .sort((a, b) => (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0))
    .slice(0, MAX_SAMPLE);
  const closes = (await Promise.all(sample.map((v) => source.priceAt(v.coinId, closeUnix)))).filter(
    (p): p is number => p != null && p > 0,
  );
  if (!closes.length) return null;
  return {
    closeAt: new Date(closeUnix * 1000).toISOString(),
    priceUsd: median(closes),
    method: "median-of-tokens-at-close",
    sampleSize: closes.length,
  };
}

/**
 * The same snapshot without CoinGecko: Tadashi's registry, Jupiter's prices and Tadashi's own close sample.
 * Used when CoinGecko can't answer (an outage, or a key that ran out), so a check never depends on one data provider.
 * The 24-hour volume is Jupiter's too, or empty if it doesn't answer. A token counts as tradable by its liquidity.
 */
export async function ownSnapshot(stock: RegistryStock, now: Date): Promise<StockSnapshot> {
  // Without listed prices (Jupiter's price API rate-limited too), the snapshot still stands: the check's own quotes
  // are what say whether and at what cost a token can be bought.
  const [prices, volumes, close] = await Promise.all([
    jupiter.prices(stock.versions.map((v) => v.mint)).catch(() => new Map<string, { usdPrice?: number; liquidityUsd?: number }>()),
    coveredVolumes().catch(() => ({}) as Record<string, number>),
    ownClose(stock.ticker, now).catch(() => null),
  ]);
  const { status } = marketState(now);
  const reference: CloseReference | null = close
    ? { closeAt: close.closeAt, priceUsd: close.priceUsd, method: "median-of-tokens-at-close", sampleSize: close.sampleSize }
    : null;
  const solanaVersions = stock.versions
    .map((v) => {
      const p = prices.get(v.mint);
      const priceUsd = p?.usdPrice ?? null;
      return {
        coinId: v.coingeckoId,
        symbol: v.symbol,
        issuer: v.issuer,
        mint: v.mint,
        priceUsd,
        volume24hUsd: volumes[v.mint] ?? null,
        tradable: priceUsd != null && (p?.liquidityUsd ?? 0) >= MIN_VOLUME_USD,
        gapPct: reference && priceUsd ? (priceUsd / reference.priceUsd - 1) * 100 : null,
      };
    })
    .sort((a, b) => Number(b.tradable) - Number(a.tradable) || (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0));
  return { rwaId: stock.rwaId, name: stock.name, symbol: stock.ticker, market: status, reference, solanaVersions, source: "Tadashi", asOf: now.toISOString() };
}

export async function getStockSnapshot(source: TokenizedStockSource, rwaId: string, now: Date): Promise<StockSnapshot> {
  const { name, symbol, versions } = await source.listVersions(rwaId);
  const { status, lastClose } = marketState(now);
  const reference = await closeReference(source.name, rwaId, Math.floor(lastClose.getTime() / 1000));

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
