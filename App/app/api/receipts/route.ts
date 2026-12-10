import { connection } from "next/server";
import { verifyBuy } from "@/lib/adapters/solana-rpc";
import { anchorEnabled, solanaMemo } from "@/lib/adapters/solana-memo";
import { getCheck, MAX_AMOUNT, MIN_AMOUNT } from "@/lib/check";
import { stockByTicker } from "@/lib/compare";
import { isSolanaAddress } from "@/lib/holdings";
import { allow } from "@/lib/rate";
import { checkReceiptBody, sealReceipt } from "@/lib/receipt";
import { redisConfigured, redisReceipts } from "@/lib/stores/redis";

/**
 * Makes a receipt. The browser only names what to check (ticker, amount, and optionally a buy's signature);
 * the server recomputes every number, verifies the buy on chain, hashes the result and stores it.
 */
export async function POST(req: Request) {
  await connection();
  if (!allow(req, "receipts", 10)) return Response.json({ error: "too many receipts, wait a minute" }, { status: 429 });
  if (!redisConfigured()) return Response.json({ error: "receipts are not configured" }, { status: 503 });
  const input = (await req.json().catch(() => null)) as { ticker?: string; amount?: number; trade?: { signature?: string; wallet?: string; mint?: string } } | null;
  const stock = stockByTicker(String(input?.ticker ?? ""));
  const amount = Number(input?.amount);
  if (!stock || !Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) return Response.json({ error: "invalid input" }, { status: 400 });

  let trade: { signature: string; wallet: string; mint: string } | undefined;
  if (input?.trade) {
    const { signature = "", wallet = "", mint = "" } = input.trade;
    if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature) || !isSolanaAddress(wallet) || !stock.versions.some((v) => v.mint === mint)) {
      return Response.json({ error: "invalid trade" }, { status: 400 });
    }
    if (!(await verifyBuy(signature, wallet, mint))) return Response.json({ error: "buy not found on chain yet" }, { status: 409 });
    trade = { signature, wallet, mint };
  }

  const now = new Date();
  const check = await getCheck(stock.ticker, Math.round(amount), now);
  if (!check) return Response.json({ error: "prices unavailable" }, { status: 502 });
  const receipt = sealReceipt(checkReceiptBody(check, now, trade));
  await redisReceipts.save(receipt);
  if (anchorEnabled()) {
    try {
      const a = await solanaMemo.anchor(`tadashi:${receipt.root}`);
      await redisReceipts.setAnchor(receipt.id, { network: solanaMemo.network, ...a });
    } catch { /* the receipt stands without the anchor; it can be anchored later */ }
  }
  return Response.json({ id: receipt.id, root: receipt.root });
}
