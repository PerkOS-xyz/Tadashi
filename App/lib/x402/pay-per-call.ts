import "server-only";
// Paying for one API call with x402, without a key or an account: a program asks, gets a 402 that says what it costs,
// sends the same request with a signed USDC payment, and gets the answer. Same endpoints, same data as with a key.
//
// The order is the protocol's: check the payment, work out the answer, put the payment on Solana, and only then hand the
// answer over. Nothing is charged for an answer Tadashi couldn't give, and nothing is delivered before it is paid.
import { treasuryWallet } from "@/lib/api/treasury";
import { USDC_MAINNET } from "@/lib/api/pay";
import { ration, within } from "@/lib/rate";
import { shared } from "@/lib/shared-cache";
import { kv } from "@/lib/stores/redis";
import { catalogEntry, SERVICE } from "@/lib/x402/catalog";
import { httpFacilitator, type Facilitator } from "@/lib/x402/facilitator";
import { encode, H_REQUIRED, H_RESPONSE, H_SIGNATURE, messageHash, parsePayment, sameTerms, SOLANA_DEVNET, SOLANA_MAINNET, type PaymentRequired, type Requirements, type Settlement } from "@/lib/x402/protocol";
import { PRICE_USD } from "@/lib/x402/price";

export const X402_PAYMENTS = "tadashi:x402:payments";
const ORIGIN = "https://www.tadashi.app";
const HOW_WITH_KEY = `or send a Tadashi API key as 'Authorization: Bearer tds_…' (a free one: ${ORIGIN}/en/developers#key)`;

/** Mainnet and USDC, always, on the deployed site. Another network only to test it on a developer's machine. */
function rail() {
  const test = process.env.X402_NETWORK === "solana-devnet" && !process.env.VERCEL;
  return test ? { network: SOLANA_DEVNET, asset: process.env.X402_ASSET || "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU" } : { network: SOLANA_MAINNET, asset: USDC_MAINNET };
}

const g = globalThis as unknown as { __x402Terms?: { at: number; terms: Requirements | null } };

/** What one call costs and where it is paid. Null when paying per call is off: no treasury, switched off, or no facilitator. */
export async function terms(facilitator: Facilitator = httpFacilitator): Promise<Requirements | null> {
  if (process.env.X402 === "off") return null;
  const hit = g.__x402Terms;
  if (hit && Date.now() - hit.at < 60_000) return hit.terms;
  const payTo = treasuryWallet();
  const { network, asset } = rail();
  const feePayer = payTo ? await shared(kv, `tadashi:x402:feepayer:${network}`, { fresh: 600, keep: 86_400, waitMs: 3000 }, () => facilitator.feePayer(network)).catch(() => null) : null;
  const out: Requirements | null = payTo && feePayer ? { scheme: "exact", network, amount: String(Math.round(PRICE_USD * 1e6)), asset, payTo, maxTimeoutSeconds: 60, extra: { feePayer } } : null;
  g.__x402Terms = { at: Date.now(), terms: out };
  return out;
}

const NO_STORE = { "cache-control": "no-store" };

export function paymentRequired(req: Request, r: Requirements, error: string): PaymentRequired {
  const u = new URL(req.url);
  const listed = catalogEntry(u.pathname);
  return {
    x402Version: 2,
    error,
    resource: { url: `${ORIGIN}${u.pathname}${u.search}`, description: listed?.description ?? "Tadashi: a check on tokenized stocks on Solana, read from the chain and Jupiter.", mimeType: "application/json", ...SERVICE },
    accepts: [r],
    ...(listed ? { extensions: listed.extensions } : {}),
  };
}

/** The 402: what it costs in the header (the protocol's place for it) and again in the body, for whoever reads it. */
export function challenge(req: Request, r: Requirements, message?: string, extra: Record<string, string> = {}): Response {
  const pr = paymentRequired(req, r, message ?? `Pay $${PRICE_USD} in USDC on Solana for this call with x402, ${HOW_WITH_KEY}.`);
  return Response.json(
    { error: { code: "payment-required", message: pr.error }, x402Version: 2, accepts: pr.accepts },
    { status: 402, headers: { ...NO_STORE, [H_REQUIRED]: encode(pr), ...extra } },
  );
}

interface Kept { state: "working" | "pending" | "settled" | "used"; url: string; body?: unknown; settlement?: Settlement }
const keptKey = (hash: string) => `tadashi:x402:pay:${hash}`;
const ANSWER_SECONDS = 600;
const USED_SECONDS = 30 * 86_400;
const json = (code: string, message: string, status: number, headers: Record<string, string> = {}) => Response.json({ error: { code, message } }, { status, headers: { ...NO_STORE, ...headers } });

/**
 * One paid call. `answer` works out the response body, or returns a Response when there is nothing to charge for (a
 * request that isn't valid, a source that didn't answer).
 */
export async function payPerCall(req: Request, r: Requirements, answer: () => Promise<{ body: unknown } | Response>, facilitator: Facilitator = httpFacilitator): Promise<Response> {
  if (!(await within(req, "x402", 120))) return json("rate-limited", "Too many paid calls this minute from this address. Nothing was charged.", 429, { "retry-after": "60" });
  const payment = parsePayment(req.headers.get(H_SIGNATURE) ?? "");
  if (!payment) return json("invalid-payment", `The ${H_SIGNATURE} header is not a valid x402 v2 payment for Solana. Nothing was charged.`, 400, { [H_REQUIRED]: encode(paymentRequired(req, r, "invalid_payload")) });
  if (!sameTerms(payment.accepted, r)) return challenge(req, r, "The payment is for other terms than the ones in force. Nothing was charged.");

  const u = new URL(req.url);
  const url = u.pathname + u.search;
  const id = messageHash(payment.payload.transaction)!;
  const key = keptKey(id);
  const keep = (k: Kept, seconds: number) => kv.set(key, JSON.stringify(k), seconds).catch(() => {});

  // The same payment again: the answer it already paid for (a connection that dropped), never a second one.
  if (!(await kv.setNx(key, JSON.stringify({ state: "working", url } satisfies Kept), 120))) {
    const raw = await kv.get(key);
    const was = raw ? (JSON.parse(raw) as Kept) : null;
    if (was && was.url !== url) return challenge(req, r, "That payment was used for another call. Sign a new one.");
    if (was?.state === "settled") return deliver(was.body, was.settlement!);
    if (was?.state === "pending") return settle(was.body, true);
    if (was?.state === "used") return challenge(req, r, "That payment was already used. Sign a new one.");
    return json("in-progress", "This payment is being processed. Ask again in a moment with the same payment.", 409, { "retry-after": "2" });
  }

  let payer: string | undefined;
  try {
    // The facilitator charges Tadashi per request: made-up payments from many addresses must not add up.
    if (!(await ration("x402-verify", 600))) throw new Error("too many payments to check this minute");
    const v = await facilitator.verify(payment, r);
    if (!v.isValid) {
      await kv.del(key);
      return challenge(req, r, `The payment was not accepted: ${v.invalidReason ?? "invalid"}. Nothing was charged.`, { [H_RESPONSE]: encode({ success: false, errorReason: v.invalidReason ?? "invalid_payload", transaction: "", network: r.network, payer: v.payer } satisfies Settlement) });
    }
    payer = v.payer;
  } catch {
    await kv.del(key);
    return json("payment-unavailable", "The payment could not be checked right now. Nothing was charged.", 503, { "retry-after": "10" });
  }

  let out: { body: unknown } | Response;
  try {
    out = await answer();
  } catch (e) {
    await kv.del(key);
    throw e;
  }
  if (out instanceof Response) {
    await kv.del(key);
    return out;
  }
  return settle(out.body, false);

  async function settle(body: unknown, waiting: boolean): Promise<Response> {
    let s: Settlement;
    try {
      s = await facilitator.settle(payment!, r);
    } catch {
      s = { success: false, errorReason: "settlement_pending", transaction: "", network: r.network, payer };
    }
    if (!s.success && s.errorReason === "settlement_pending") {
      // Nobody knows yet whether it went through: the answer waits here for the same payment to come back for it.
      await keep({ state: "pending", url, body }, ANSWER_SECONDS);
      return challenge(req, r, "The payment is still being confirmed on Solana. Send the same request with the same payment in a few seconds: don't sign a new one.", { [H_RESPONSE]: encode(s), "retry-after": "3" });
    }
    if (!s.success || !s.transaction || s.network !== r.network) {
      await keep({ state: "used", url }, USED_SECONDS);
      return challenge(req, r, `The payment did not go through: ${s.errorReason ?? "unexpected_settle_error"}.`, { [H_RESPONSE]: encode({ ...s, success: false }) });
    }
    // One transaction on Solana pays for one thing, whatever it looked like when it arrived. Plans use the same marks.
    // The money already arrived here, so a Redis that doesn't answer must not keep the answer from whoever paid.
    const mark = `tadashi:api:paid:${s.transaction}`;
    const first = await kv.setNxForever(mark, `x402 ${id}`).catch(() => true);
    // Marked already, by this same payment: fine while its answer waits to be handed over, a repeat if it starts anew.
    if (!first && (!waiting || (await kv.get(mark).catch(() => null)) !== `x402 ${id}`)) {
      await keep({ state: "used", url }, USED_SECONDS);
      return challenge(req, r, "That payment was already used. Sign a new one.");
    }
    if (first) await kv.push(X402_PAYMENTS, JSON.stringify({ at: new Date().toISOString(), signature: s.transaction, payer: s.payer ?? payer ?? null, amount: r.amount, asset: r.asset, network: r.network, path: u.pathname })).catch(() => {});
    await keep({ state: "settled", url, body, settlement: s }, ANSWER_SECONDS);
    return deliver(body, s);
  }
}

const deliver = (body: unknown, s: Settlement) => Response.json(body, { headers: { ...NO_STORE, "x-tadashi-plan": "pay-per-call", [H_RESPONSE]: encode(s) } });
