import { connection } from "next/server";
import { sellOrder } from "@/lib/adapters/jupiter";
import { mintUnits, solanaRpc } from "@/lib/adapters/solana-rpc";
import { buyBlocked, countryOf } from "@/lib/geo";
import { isSolanaAddress } from "@/lib/holdings";
import { ration, within } from "@/lib/rate";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

/**
 * Prepares a sale: a Jupiter Swap V2 order (stock token → USDC) for the holder's wallet to sign. The same rules as
 * buying: blocked by country here, the user declares they are not a US resident, and Tadashi's fee is the same.
 * `amount` is the token amount as the wallet shows it (with the issuer's balance adjustment).
 */
export async function POST(req: Request) {
  await connection();
  if (buyBlocked(countryOf(req.headers))) return Response.json({ error: "country-blocked" }, { status: 403 });
  if (!(await within(req, "sell", 12))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  const input = (await req.json().catch(() => null)) as { mint?: string; amount?: number; wallet?: string; notUsPerson?: boolean } | null;
  if (input?.notUsPerson !== true) return Response.json({ error: "declaration-required" }, { status: 400 });
  const mint = String(input.mint ?? "");
  const wallet = String(input.wallet ?? "");
  const amount = Number(input.amount);
  if (!SOLANA_STOCKS.some((s) => s.versions.some((v) => v.mint === mint)) || !isSolanaAddress(wallet) || !Number.isFinite(amount) || amount <= 0 || amount > 1e9) {
    return Response.json({ error: "invalid input" }, { status: 400 });
  }
  // Asking for an order needs no signature: many addresses together must not use up Jupiter's allowance for everyone else.
  if (!(await ration("swap-orders", 60))) return Response.json({ error: "busy, try again in a minute" }, { status: 503, headers: { "retry-after": "60" } });
  const [units, controls] = await Promise.all([mintUnits(mint), solanaRpc.controls(mint).catch(() => null)]);
  if (controls?.paused) return Response.json({ error: "paused" }, { status: 409 });
  if (!units) return Response.json({ error: "unread" }, { status: 502 });
  const raw = BigInt(Math.floor((amount / units.multiplier) * 10 ** units.decimals));
  if (raw <= BigInt(0)) return Response.json({ error: "invalid input" }, { status: 400 });

  const order = await sellOrder(mint, raw, wallet).catch(() => null);
  if (!order) return Response.json({ error: "jupiter" }, { status: 502 });
  if (!order.outAmount) return Response.json({ error: "no-route" }, { status: 409 });
  if (!order.transaction || !order.requestId) return Response.json({ error: order.errorMessage ?? order.error ?? "no-transaction" }, { status: 409 });
  return Response.json({
    tx: order.transaction,
    requestId: order.requestId,
    usdc: Number(order.outAmount) / 1e6,
    priceImpactPct: Math.abs(Number(order.priceImpactPct ?? 0)) * 100,
    tadashiFeeBps: order.tadashiFeeBps,
    feeMint: order.feeMint ?? null,
  });
}
