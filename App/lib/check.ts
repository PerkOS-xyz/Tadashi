import "server-only";
// The check: for a USD amount, what each Solana version really costs per share, all-in.
import { coingecko } from "@/lib/adapters/coingecko";
import { jupiterQuotes } from "@/lib/adapters/jupiter";
import { solanaRpc } from "@/lib/adapters/solana-rpc";
import { getCompare } from "@/lib/compare";
import { MAX_AMOUNT, MIN_AMOUNT } from "@/lib/core/inputs";
import type { SwapQuote } from "@/lib/core/types";
import { dataChecks } from "@/lib/guard";
import type { Summary } from "@/lib/summary";

export { AMOUNTS, MAX_AMOUNT, MIN_AMOUNT } from "@/lib/core/inputs";

/** The amount to check, kept inside the range; `adjusted` says the visitor asked for something else. */
export function parseAmount(raw: string | string[] | undefined): { amount: number; adjusted: boolean } {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (v == null || v === "") return { amount: 500, adjusted: false };
  const n = Number(v);
  if (!Number.isFinite(n)) return { amount: 500, adjusted: true };
  const amount = Math.round(Math.min(MAX_AMOUNT, Math.max(MIN_AMOUNT, n)));
  return { amount, adjusted: amount !== n };
}

export async function getCheck(ticker: string, amountUsd: number, now: Date) {
  const compare = await getCompare(ticker, now);
  if (!compare) return null;
  const ref = compare.reference?.priceUsd ?? null;
  const rows = await Promise.all(
    compare.versions.map(async (v) => {
      const [quote, controls, spark] = await Promise.all([
        jupiterQuotes.quoteUsdc(v.mint as string, amountUsd).catch(
          (): SwapQuote => ({ mint: v.mint as string, amountUsd, available: false, shares: null, costPerShareUsd: null, priceImpactPct: null, route: [], reason: "error" }),
        ),
        solanaRpc.controls(v.mint as string).catch(() => null),
        coingecko
          .tokenHistory(v.coinId, 1)
          .then((pts) => {
            if (pts.length <= 48) return pts;
            const step = (pts.length - 1) / 47;
            return Array.from({ length: 48 }, (_, i) => pts[Math.round(i * step)]);
          })
          .catch(() => [] as [number, number][]),
      ]);
      // A quote isn't enough: if new holders start frozen or transfers are paused, a normal wallet can't receive it.
      const blocked = controls?.frozenByDefault ? "issuer-approval" : controls?.paused ? "paused" : null;
      // And if the token's rules could not be read right now, we don't know: it is never counted as "can be bought".
      const unread = controls === null;
      const q = blocked || unread ? { ...quote, available: false } : quote;
      return { ...v, quote: q, controls, blocked, unread, spark, costGapPct: ref && q.available && q.costPerShareUsd ? (q.costPerShareUsd / ref - 1) * 100 : null };
    }),
  );
  const buyable = rows.filter((r) => r.quote.available && r.quote.costPerShareUsd);
  const best = buyable.reduce<(typeof rows)[number] | null>(
    (b, r) => (!b || (r.quote.costPerShareUsd ?? Infinity) < (b.quote.costPerShareUsd ?? Infinity) ? r : b), null);
  // A tie: the next buyable version costs less than max($0.25, 0.1% of the amount) more for this amount.
  const tieLimit = Math.max(0.25, amountUsd * 0.001);
  const runnersUp = best
    ? buyable
        .filter((r) => r.mint !== best.mint)
        .map((r) => ({ row: r, extraUsd: amountUsd * ((r.quote.costPerShareUsd as number) / (best.quote.costPerShareUsd as number) - 1) }))
        .sort((a, b) => a.extraUsd - b.extraUsd)
    : [];
  const ties = runnersUp.filter((r) => r.extraUsd < tieLimit);
  const guard = dataChecks(rows, compare.market);
  const summary: Summary = {
    ticker: compare.stock.ticker,
    name: compare.stock.name,
    amountUsd,
    closed: compare.market === "closed",
    tokens: rows.map((r) => ({
      issuer: r.issuer,
      symbol: r.symbol,
      buyable: r.quote.available,
      why: r.quote.available ? null : r.blocked === "issuer-approval" ? "approval" : r.blocked === "paused" ? "paused" : r.unread ? "rules" : r.quote.reason === "error" ? "error" : "no-route",
      powers: r.controls ? { freeze: r.controls.canFreeze, move: r.controls.canMoveAnyBalance, pause: r.controls.canPause } : null,
    })),
    best: best && best.quote.costPerShareUsd ? { issuer: best.issuer, symbol: best.symbol, costPerShareUsd: best.quote.costPerShareUsd, gapPct: best.costGapPct } : null,
    spreadUsd: runnersUp.length ? runnersUp[runnersUp.length - 1].extraUsd : null,
  };
  return { ...compare, amountUsd, rows, best, runnersUp, ties, guard, summary };
}

export type CheckData = NonNullable<Awaited<ReturnType<typeof getCheck>>>;
