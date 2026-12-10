import { connection } from "next/server";
import { freshQuote, swapTransaction } from "@/lib/adapters/jupiter";
import { mintUnits, solanaRpc } from "@/lib/adapters/solana-rpc";
import { MAX_AMOUNT, MIN_AMOUNT } from "@/lib/check";
import { stockByTicker } from "@/lib/compare";
import { buyBlocked, countryOf } from "@/lib/geo";
import { isSolanaAddress } from "@/lib/holdings";
import { allow } from "@/lib/rate";

/**
 * Prepares a buy: an unsigned Jupiter swap (USDC → the chosen version) for the user's wallet to sign.
 * Not for US persons: blocked by country here on the server, and the user must declare it too.
 */
export async function POST(req: Request) {
  await connection();
  if (buyBlocked(countryOf(req.headers))) return Response.json({ error: "us-blocked" }, { status: 403 });
  if (!allow(req, "buy", 12)) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  const input = (await req.json().catch(() => null)) as { ticker?: string; mint?: string; amount?: number; wallet?: string; notUsPerson?: boolean } | null;
  if (input?.notUsPerson !== true) return Response.json({ error: "declaration-required" }, { status: 400 });
  const stock = stockByTicker(String(input.ticker ?? ""));
  const mint = String(input.mint ?? "");
  const wallet = String(input.wallet ?? "");
  const amount = Number(input.amount);
  if (!stock || !stock.versions.some((v) => v.mint === mint) || !isSolanaAddress(wallet) || !Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
    return Response.json({ error: "invalid input" }, { status: 400 });
  }
  const controls = await solanaRpc.controls(mint).catch(() => null);
  if (controls?.frozenByDefault || controls?.paused) return Response.json({ error: "not-buyable" }, { status: 409 });

  const quote = await freshQuote(mint, amount);
  if (!quote) return Response.json({ error: "no-route" }, { status: 409 });
  const units = await mintUnits(mint);
  const shares = units ? (Number(quote.outAmount) / 10 ** units.decimals) * units.multiplier : null;
  try {
    const tx = await swapTransaction(quote, wallet);
    return Response.json({
      tx,
      shares,
      costPerShareUsd: shares ? amount / shares : null,
      priceImpactPct: Number(quote.priceImpactPct ?? 0) * 100,
    });
  } catch (err) {
    return Response.json({ error: (err as Error).message.slice(0, 160) }, { status: 502 });
  }
}
