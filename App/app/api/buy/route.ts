import { connection } from "next/server";
import { swapOrder } from "@/lib/adapters/jupiter";
import { mintUnits, solanaRpc } from "@/lib/adapters/solana-rpc";
import { MAX_AMOUNT, MIN_AMOUNT } from "@/lib/check";
import { stockByTicker } from "@/lib/compare";
import { buyBlocked, countryOf } from "@/lib/geo";
import { isSolanaAddress } from "@/lib/holdings";
import { ration, within } from "@/lib/rate";

/**
 * Prepares a buy: a Jupiter Ultra order (USDC → the chosen version) for the user's wallet to sign.
 * Blocked by country here on the server, and the user must also declare they are not a US resident.
 */
export async function POST(req: Request) {
  await connection();
  if (buyBlocked(countryOf(req.headers))) return Response.json({ error: "country-blocked" }, { status: 403 });
  if (!(await within(req, "buy", 12))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  const input = (await req.json().catch(() => null)) as { ticker?: string; mint?: string; amount?: number; wallet?: string; notUsPerson?: boolean } | null;
  if (input?.notUsPerson !== true) return Response.json({ error: "declaration-required" }, { status: 400 });
  const stock = stockByTicker(String(input.ticker ?? ""));
  const mint = String(input.mint ?? "");
  const wallet = String(input.wallet ?? "");
  const amount = Number(input.amount);
  if (!stock || !stock.versions.some((v) => v.mint === mint) || !isSolanaAddress(wallet) || !Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
    return Response.json({ error: "invalid input" }, { status: 400 });
  }
  // Asking for an order needs no signature: many addresses together must not use up Jupiter's allowance for everyone else.
  if (!(await ration("swap-orders", 60))) return Response.json({ error: "busy, try again in a minute" }, { status: 503, headers: { "retry-after": "60" } });
  const controls = await solanaRpc.controls(mint).catch(() => null);
  if (controls?.frozenByDefault || controls?.paused) return Response.json({ error: "not-buyable" }, { status: 409 });

  const order = await swapOrder(mint, amount, wallet);
  if (!order.outAmount) return Response.json({ error: "no-route" }, { status: 409 });
  if (!order.transaction || !order.requestId) return Response.json({ error: order.errorMessage ?? order.error ?? "no-transaction" }, { status: 409 });
  const units = await mintUnits(mint);
  const shares = units ? (Number(order.outAmount) / 10 ** units.decimals) * units.multiplier : null;
  return Response.json({
    tx: order.transaction,
    requestId: order.requestId,
    shares,
    costPerShareUsd: shares ? amount / shares : null,
    priceImpactPct: Math.abs(Number(order.priceImpactPct ?? 0)) * 100,
    type: order.swapType ?? null,
    feeBps: order.feeBps ?? null,
    tadashiFeeBps: order.tadashiFeeBps,
  });
}
