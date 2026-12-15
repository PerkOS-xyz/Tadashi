import "server-only";
// A wallet's stock tokens: what the issuer can do with each one (read from the mint), valued now and set against the last close.
import { jupiter } from "@/lib/adapters/jupiter";
import { mintUnits, rawBalances, rpcRead, solanaRpc, USDC_MINT_ADDRESS } from "@/lib/adapters/solana-rpc";
import { getCompare } from "@/lib/compare";
import { readChanges, watchInfo } from "@/lib/mint-watch-store";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

export { isSolanaAddress } from "@/lib/core/inputs";

export async function getHoldings(owner: string, now: Date) {
  const index = new Map(SOLANA_STOCKS.flatMap((s) => s.versions.map((v) => [v.mint, { stock: s, version: v }] as const)));
  // One pass over the wallet's token accounts gives the stock tokens and the USDC (public nodes limit this call).
  // SOL too: the network charges each transaction in SOL, so a buy needs a little of it besides the USDC.
  // Null when it could not be read: never taken for "no SOL".
  const [raw, sol] = await Promise.all([
    rawBalances(owner, new Set([...index.keys(), USDC_MINT_ADDRESS])),
    rpcRead<{ value: number }>("getBalance", [owner]).then((r) => r.value / 1e9).catch(() => null),
  ]);
  const usdc = Number(raw.get(USDC_MINT_ADDRESS) ?? BigInt(0)) / 1e6;
  raw.delete(USDC_MINT_ADDRESS);
  const held = [...raw.entries()].filter(([, amt]) => amt > BigInt(0));
  if (!held.length) return { owner, holdings: [], totalUsd: 0, usdc, sol, issuerChanges: [], watchingSince: null };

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
        // What the mint says right now, not only what the issuer could do. null: not read.
        paused: c ? c.paused : null,
        hook: c ? c.transferHookActive : null,
        multiplier: c ? (c.balanceMultiplier ?? null) : null,
      };
    }),
  );
  // Dust (under a cent) is left out: it isn't a holding anyone acts on. A holding without a price right now stays,
  // shown as such: "we can't value this now" is something its owner needs to see.
  const kept = holdings
    .filter((h) => (h.valueUsd == null ? (h.amount ?? 0) > 0 : h.valueUsd >= 0.01))
    .sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));
  // What changed in the rules of these tokens in the last 30 days, seen by Tadashi's hourly watch.
  const [issuerChanges, watch] = await Promise.all([
    readChanges({ mints: new Set(kept.map((h) => h.mint)), since: new Date(now.getTime() - 30 * 86_400_000), limit: 20 }).catch(() => []),
    watchInfo().catch(() => ({ since: null, last: null })),
  ]);
  return { owner, holdings: kept, totalUsd: kept.reduce((s, h) => s + (h.valueUsd ?? 0), 0), usdc, sol, issuerChanges, watchingSince: watch.since };
}

export type HoldingsData = Awaited<ReturnType<typeof getHoldings>>;
