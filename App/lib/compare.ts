import "server-only";
// What the compare screen needs: the snapshot plus the plain-language verdict inputs.
import { cache } from "react";
import { coingecko } from "@/lib/adapters/coingecko";
import { solanaRpc } from "@/lib/adapters/solana-rpc";
import { marketState, nextOpen } from "@/lib/market/nyse";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { getStockSnapshot, ownSnapshot } from "@/lib/snapshot";

export const stockByTicker = (ticker: string) => SOLANA_STOCKS.find((s) => s.ticker === ticker.toUpperCase());

export async function getCompare(ticker: string, now: Date) {
  const stock = stockByTicker(ticker);
  if (!stock) return null;
  // CoinGecko first; when it can't answer, Tadashi's own prices and close, so the check still works.
  const snap = await getStockSnapshot(coingecko, stock.rwaId, now).catch(() => ownSnapshot(stock, now));
  const { lastClose } = marketState(now);
  // Prefer our registry's labels; the provider's symbols vary ("NVDA" vs "NVDAX").
  const labelled = snap.solanaVersions.map((v) => {
    const reg = stock.versions.find((r) => r.mint === v.mint);
    return { ...v, symbol: reg?.symbol ?? v.symbol, issuer: reg?.issuer ?? v.issuer };
  });
  const tradable = labelled.filter((v) => v.tradable && v.priceUsd);
  const cheapest = tradable.reduce<(typeof labelled)[number] | null>((best, v) => (!best || (v.priceUsd ?? Infinity) < (best.priceUsd ?? Infinity) ? v : best), null);
  return {
    stock,
    market: snap.market,
    source: snap.source,
    reference: snap.reference,
    lastClose,
    nextOpen: nextOpen(now),
    versions: labelled,
    cheapest,
  };
}

export type CompareData = NonNullable<Awaited<ReturnType<typeof getCompare>>>;

/**
 * The same reads, done once per request: the check and the loading rows (which say when each read is done) share them.
 * Keyed by ticker and a 10-second slot of time, since a Date object is a new key every time.
 */
const compareSlot = cache((ticker: string, slot: number) => getCompare(ticker, new Date(slot)));
export const compareOnce = (ticker: string, now: Date) => compareSlot(ticker, Math.floor(now.getTime() / 10_000) * 10_000);
export const controlsOnce = cache((mint: string) => solanaRpc.controls(mint));
