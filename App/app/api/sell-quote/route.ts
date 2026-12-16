import { connection } from "next/server";
import { sellQuote } from "@/lib/adapters/jupiter";
import { mintUnits, solanaRpc } from "@/lib/adapters/solana-rpc";
import { ration, within } from "@/lib/rate";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

/**
 * "Can I still sell?": what Jupiter would give in USDC right now for an amount of a covered stock token, or why not.
 * A quote only: nothing is signed or sent. ?mint=<address>&amount=<tokens as the wallet shows them>
 */
export async function GET(req: Request) {
  await connection();
  const q = new URL(req.url).searchParams;
  const mint = q.get("mint") ?? "";
  const amount = Number(q.get("amount"));
  if (!SOLANA_STOCKS.some((s) => s.versions.some((v) => v.mint === mint)) || !Number.isFinite(amount) || amount <= 0 || amount > 1e9) {
    return Response.json({ error: "invalid input" }, { status: 400 });
  }
  if (!(await within(req, "sell-quote", 20))) return Response.json({ error: "too many requests, wait a minute" }, { status: 429 });
  if (!(await ration("sell-quotes", 30))) return Response.json({ error: "busy, try again in a minute" }, { status: 503, headers: { "retry-after": "60", "cache-control": "no-store" } });
  try {
    const [units, controls] = await Promise.all([mintUnits(mint), solanaRpc.controls(mint).catch(() => null)]);
    if (controls?.paused) return Response.json({ state: "paused" }, { headers: { "cache-control": "no-store" } });
    if (!units) return Response.json({ state: "error" }, { status: 502 });
    // The wallet shows the scaled amount; Jupiter swaps base units.
    const raw = BigInt(Math.floor((amount / units.multiplier) * 10 ** units.decimals));
    if (raw <= BigInt(0)) return Response.json({ error: "invalid input" }, { status: 400 });
    const r = await sellQuote(mint, raw);
    return Response.json(r.available ? { state: "ok", ...r } : { state: "no-route" }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ state: "error" }, { status: 502 });
  }
}
