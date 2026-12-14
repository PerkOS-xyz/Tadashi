import "server-only";
// A wallet's stock tokens: what the issuer can do with each one (read from the mint), valued now and set against the last close.
import { jupiter } from "@/lib/adapters/jupiter";
import { mintUnits, rawBalances, solanaRpc, USDC_MINT_ADDRESS } from "@/lib/adapters/solana-rpc";
import { getCompare } from "@/lib/compare";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

export const isSolanaAddress = (a: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);

export async function getHoldings(owner: string, now: Date) {
  const index = new Map(SOLANA_STOCKS.flatMap((s) => s.versions.map((v) => [v.mint, { stock: s, version: v }] as const)));
  // One pass over the wallet's token accounts gives the stock tokens and the USDC (public nodes limit this call).
  const raw = await rawBalances(owner, new Set([...index.keys(), USDC_MINT_ADDRESS]));
  const usdc = Number(raw.get(USDC_MINT_ADDRESS) ?? BigInt(0)) / 1e6;
  raw.delete(USDC_MINT_ADDRESS);
  const held = [...raw.entries()].filter(([, amt]) => amt > BigInt(0));
  if (!held.length) return { owner, holdings: [], totalUsd: 0, usdc };

  // Jupiter first; if it's rate-limited or down, fall back to the listed price from the stock source.
  const prices = await jupiter.prices(held.map(([m]) => m)).catch(() => new Map());
  const holdings = await Promise.all(
    held.map(async ([mint, amt]) => {
      const { stock, version } = index.get(mint)!;
      const units = await mintUnits(mint).catch(() => null);
      const amount = units ? (Number(amt) / 10 ** units.decimals) * units.multiplier : null;
      const compare = await getCompare(stock.ticker, now).catch(() => null);
      // The same read the check uses. null means the mint could not be read right now, never "no powers".
      const c = await solanaRpc.controls(mint).catch(() => null);
      const priceUsd = prices.get(mint)?.usdPrice ?? compare?.versions.find((v) => v.mint === mint)?.priceUsd ?? null;
      const ref = compare?.reference?.priceUsd ?? null;
      return {
        ticker: stock.ticker,
        name: stock.name,
        symbol: version.symbol,
        issuer: version.issuer,
        mint,
        amount,
        priceUsd,
        valueUsd: amount != null && priceUsd != null ? amount * priceUsd : null,
        gapPct: ref && priceUsd ? (priceUsd / ref - 1) * 100 : null,
        market: compare?.market ?? null,
        powers: c ? { freeze: c.canFreeze, pause: c.canPause, move: c.canMoveAnyBalance } : null,
      };
    }),
  );
  // Dust (under a cent) is left out: it isn't a holding anyone acts on.
  const kept = holdings.filter((h) => (h.valueUsd ?? 0) >= 0.01).sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0));
  return { owner, holdings: kept, totalUsd: kept.reduce((s, h) => s + (h.valueUsd ?? 0), 0), usdc };
}

export type HoldingsData = Awaited<ReturnType<typeof getHoldings>>;
