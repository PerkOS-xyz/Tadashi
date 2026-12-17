import { getHoldings } from "@/lib/holdings";
import { guessLang } from "@/lib/intent";
import { isLang, type Lang } from "@/lib/i18n";
import { walletVerdict } from "@/lib/summary";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { connection } from "next/server";
import { verifyBuy } from "@/lib/adapters/solana-rpc";
import { anchorEnabled, solanaMemo } from "@/lib/adapters/solana-memo";
import { getCheck, MAX_AMOUNT, MIN_AMOUNT } from "@/lib/check";
import { stockByTicker } from "@/lib/compare";
import type { StoredReceipt } from "@/lib/core/types";
import { isSolanaAddress } from "@/lib/holdings";
import { parseIntent } from "@/lib/intent";
import { countStat, isSource, partnerAllow, partnerAuthorized } from "@/lib/partner";
import { ration, within } from "@/lib/rate";
import { checkReceiptBody, sealReceipt } from "@/lib/receipt";
import { buildSummary } from "@/lib/receipt-summary";
import { kv, redisConfigured, redisReceipts } from "@/lib/stores/redis";

interface Input {
  ticker?: string;
  amount?: number;
  text?: string;
  lang?: string;
  trade?: { signature?: string; wallet?: string; mint?: string };
  idempotencyKey?: string;
  source?: string;
  requestedBy?: { platform?: string; userId?: string; handle?: string; postId?: string };
}

const IDEM_TTL = 7 * 86_400;
const ANCHORS_PER_DAY = Math.max(1, Number(process.env.ANCHORS_PER_DAY) || 400);
/** Anchors kept apart for receipts of a real buy, so made-up checks can't use them all. */
const BUY_ANCHORS_PER_DAY = 200;
/** Receipts are kept for good and anyone can ask for one: far above real use, and a wall against filling the storage. */
const RECEIPTS_PER_DAY = 1000;

/**
 * Makes a receipt. The caller names what to check (ticker + amount, or free text); the server recomputes every
 * number, verifies a buy on chain if one is given, hashes the result, stores it and anchors the hash on Solana.
 *
 * Partners (the Aun bot on X) send `x-tadashi-key`. With it: shared limits (60/min + daily cap), free-text
 * parsing, idempotency by `idempotencyKey`, and `source` / `requestedBy` kept beside the receipt (not hashed).
 */
export async function POST(req: Request) {
  await connection();
  if (!redisConfigured()) return Response.json({ error: "receipts are not configured" }, { status: 503 });
  const partner = partnerAuthorized(req);
  if (partner) {
    const gate = await partnerAllow();
    if (!gate.ok) return Response.json({ error: gate.error }, { status: 429 });
  } else if (!(await within(req, "receipts", 10))) {
    return Response.json({ error: "too many receipts, wait a minute" }, { status: 429 });
  }

  const input = ((await req.json().catch(() => null)) ?? {}) as Input;
  const langHint = typeof input.lang === "string" && isLang(input.lang) ? input.lang : undefined;

  // What to check: explicit ticker + amount, or free text parsed here (one source of truth for aliases).
  let ticker = String(input.ticker ?? "");
  let amount = Number(input.amount);
  let lang: Lang = langHint ?? "en";
  let intentInfo: { amountDefaulted: boolean; amountClamped: boolean } | undefined;
  // A wallet address in a partner's text ("check my wallet <address>") gets the wallet's state, not a stock check:
  // the same answer shape (short lines and a link), no receipt sealed. The link opens the dashboard on that wallet.
  if (partner && typeof input.text === "string") {
    const owner = walletIn(input.text);
    if (owner) {
      const wlang = langHint ?? guessLang(input.text);
      const h = await getHoldings(owner, new Date()).catch(() => null);
      if (!h) return Response.json({ error: "wallet unread" }, { status: 502 });
      const source = isSource(input.source) ? input.source : "aun";
      const line = walletVerdict(wlang, h.holdings, false);
      return Response.json({ kind: "wallet", summary: { shortLine: line, shortLineAlt: "", url: `https://www.tadashi.app/${wlang}/app?wallet=${owner}&s=${source}`, lang: wlang } });
    }
  }
  if (typeof input.text === "string" && input.text.trim()) {
    const parsed = parseIntent(input.text.slice(0, 500), langHint);
    if (!parsed.ok) return Response.json({ error: parsed.error, hint: parsed.hint, ...(parsed.covered ? { covered: parsed.covered } : {}) }, { status: 422 });
    ({ ticker, amount, lang } = parsed.intent);
    intentInfo = { amountDefaulted: parsed.intent.amountDefaulted, amountClamped: parsed.intent.amountClamped };
  }
  const stock = stockByTicker(ticker);
  if (!stock || !Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) return Response.json({ error: "invalid input" }, { status: 400 });

  // Partner-only context, kept outside the hash.
  const source = partner && isSource(input.source) ? input.source : undefined;
  const rb = input.requestedBy;
  const requestedBy =
    partner && rb && rb.platform === "x" && /^\d{1,25}$/.test(rb.userId ?? "") && /^[A-Za-z0-9_]{1,15}$/.test(rb.handle ?? "") && /^\d{1,25}$/.test(rb.postId ?? "")
      ? { platform: "x" as const, userId: rb.userId as string, handle: rb.handle as string, postId: rb.postId as string }
      : undefined;

  // Idempotency: the same key returns the same receipt, so a retried call never makes two receipts or anchors.
  const idemKey = partner && typeof input.idempotencyKey === "string" && /^[\w:.-]{3,80}$/.test(input.idempotencyKey) ? `tadashi:idem:${input.idempotencyKey}` : null;
  if (idemKey && !(await kv.setNx(idemKey, "pending", IDEM_TTL))) {
    const prior = await kv.get(idemKey);
    if (!prior || prior === "pending") return Response.json({ error: "in-progress" }, { status: 409 });
    return Response.json({ ...JSON.parse(prior), replayed: true });
  }

  try {
    let trade: { signature: string; wallet: string; mint: string } | undefined;
    if (input.trade) {
      const { signature = "", wallet = "", mint = "" } = input.trade;
      if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature) || !isSolanaAddress(wallet) || !stock.versions.some((v) => v.mint === mint)) {
        if (idemKey) await kv.del(idemKey);
        return Response.json({ error: "invalid trade" }, { status: 400 });
      }
      if (!(await verifyBuy(signature, wallet, mint))) {
        if (idemKey) await kv.del(idemKey);
        return Response.json({ error: "buy not found on chain yet" }, { status: 409 });
      }
      trade = { signature, wallet, mint };
    }

    if (!partner && !(await ration("receipts-day", RECEIPTS_PER_DAY, 86_400))) return Response.json({ error: "too many receipts today, try again tomorrow" }, { status: 429 });

    const now = new Date();
    const check = await getCheck(stock.ticker, Math.round(amount), now);
    if (!check) {
      if (idemKey) await kv.del(idemKey);
      return Response.json({ error: "prices unavailable" }, { status: 502 });
    }
    const sealed = sealReceipt(checkReceiptBody(check, now, trade));
    const receipt: StoredReceipt = { ...sealed, meta: source || requestedBy ? { source, requestedBy } : undefined };
    await redisReceipts.save(receipt);
    let anchored = false;
    // Each anchor costs a little SOL. People stay far below this many a day; past it a receipt is still sealed and kept.
    const mayAnchor = async () => partner || (await ration(trade ? "anchors-buy" : "anchors", trade ? BUY_ANCHORS_PER_DAY : ANCHORS_PER_DAY, 86_400));
    if (anchorEnabled() && (await mayAnchor())) {
      try {
        const a = await solanaMemo.anchor(`tadashi:${receipt.root}`);
        await redisReceipts.setAnchor(receipt.id, { network: solanaMemo.network, ...a });
        anchored = true;
      } catch { /* the receipt stands without the anchor; it can be anchored later */ }
    }
    await countStat(source ?? "web", "checks");

    const response = {
      id: receipt.id,
      root: receipt.root,
      summary: { ...buildSummary(check, { id: receipt.id, root: receipt.root, anchored }, lang, source), intent: intentInfo },
    };
    if (idemKey) await kv.set(idemKey, JSON.stringify(response), IDEM_TTL);
    return Response.json(response);
  } catch (err) {
    if (idemKey) await kv.del(idemKey).catch(() => {});
    return Response.json({ error: (err as Error).message.slice(0, 160) }, { status: 502 });
  }
}

const MINTS = new Set(SOLANA_STOCKS.flatMap((x) => x.versions.map((v) => v.mint)));
/** The first Solana address in a text that is not one of the covered tokens' mints (those are stocks, not wallets). */
function walletIn(text: string): string | null {
  for (const m of text.matchAll(/[1-9A-HJ-NP-Za-km-z]{32,44}/g)) if (!MINTS.has(m[0])) return m[0];
  return null;
}
