import "server-only";
// The check: for a USD amount, what each Solana version really costs per share, all-in.
import { jupiterQuotes } from "@/lib/adapters/jupiter";
import { solanaRpc } from "@/lib/adapters/solana-rpc";
import { getCompare } from "@/lib/compare";

export const AMOUNTS = [50, 500, 5000] as const;
export const MIN_AMOUNT = 10;
export const MAX_AMOUNT = 100_000;

export function parseAmount(raw: string | string[] | undefined): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isFinite(n) && n >= MIN_AMOUNT && n <= MAX_AMOUNT ? Math.round(n) : 500;
}

export async function getCheck(ticker: string, amountUsd: number, now: Date) {
  const compare = await getCompare(ticker, now);
  if (!compare) return null;
  const ref = compare.reference?.priceUsd ?? null;
  const rows = await Promise.all(
    compare.versions.map(async (v) => {
      const [quote, controls] = await Promise.all([
        jupiterQuotes.quoteUsdc(v.mint as string, amountUsd),
        solanaRpc.controls(v.mint as string).catch(() => null),
      ]);
      // A quote isn't enough: if new holders start frozen or transfers are paused, a normal wallet can't receive it.
      const blocked = controls?.frozenByDefault ? "issuer-approval" : controls?.paused ? "paused" : null;
      const q = blocked ? { ...quote, available: false } : quote;
      return { ...v, quote: q, controls, blocked, costGapPct: ref && q.available && q.costPerShareUsd ? (q.costPerShareUsd / ref - 1) * 100 : null };
    }),
  );
  const buyable = rows.filter((r) => r.quote.available && r.quote.costPerShareUsd);
  const best = buyable.reduce<(typeof rows)[number] | null>(
    (b, r) => (!b || (r.quote.costPerShareUsd ?? Infinity) < (b.quote.costPerShareUsd ?? Infinity) ? r : b), null);
  return { ...compare, amountUsd, rows, best };
}

export type CheckData = NonNullable<Awaited<ReturnType<typeof getCheck>>>;
