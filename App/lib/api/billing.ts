import "server-only";
// Paying for a plan: what a customer has to send and where, and the confirmation that reads the payment on Solana
// and switches the plan on. The treasury wallet's address is public; its key is never on the server.
import { rpcRead } from "@/lib/adapters/solana-rpc";
import { ApiError, type ApiContext } from "@/lib/api/gate";
import { freshKey, paidTimeOver, saveKey, type KeyRecord } from "@/lib/api/keys";
import { chainPayments, DAYS_PER_PAYMENT, extendPaidUntil, monthsFor, paymentIn, payReference, solanaPayUrl, toUsd, USDC_MAINNET } from "@/lib/api/pay";
import { PLAN_IDS, PLANS, type PlanId } from "@/lib/api/plans";
import { treasuryWallet } from "@/lib/api/treasury";
import { kv } from "@/lib/stores/redis";

export const PAYMENTS_LIST = "tadashi:api:payments";
export const paidKey = (signature: string) => `tadashi:api:paid:${signature}`;

export { TREASURY_WALLET, treasuryWallet } from "@/lib/api/treasury";

export const PAID_PLANS = PLAN_IDS.filter((id) => PLANS[id].priceUsd > 0);
export const isPaidPlan = (s: unknown): s is PlanId => typeof s === "string" && (PAID_PLANS as string[]).includes(s);

const status = (key: Pick<KeyRecord, "plan" | "paidUntil">, now: Date) => ({
  plan: key.plan,
  paidUntil: key.paidUntil ?? null,
  /** The paid time ran out: the key works with the Trial limits until the next payment. */
  paidTimeOver: paidTimeOver(key, now),
});

/** What to send, where, and the reference that ties the payment to this key. */
export function billingInfo({ key, plan, now }: ApiContext) {
  const recipient = treasuryWallet();
  const reference = payReference(key.id);
  return {
    key: { id: key.id, name: key.name },
    ...status(key, now),
    limitsInForce: plan.id,
    pay: recipient
      ? {
          on: true,
          network: "solana-mainnet",
          token: "USDC",
          mint: USDC_MAINNET,
          recipient,
          reference,
          daysPerPayment: DAYS_PER_PAYMENT,
          plans: PAID_PLANS.map((id) => ({
            id,
            name: PLANS[id].name,
            priceUsd: PLANS[id].priceUsd,
            solanaPay: solanaPayUrl({ recipient, amountUsd: PLANS[id].priceUsd, reference, label: "Tadashi API", message: `${PLANS[id].name} plan, ${DAYS_PER_PAYMENT} days`, memo: `tadashi:${key.id}:${id}` }),
          })),
          steps: [
            "Send the plan's price in USDC to `recipient`, with `reference` as a read-only account on the transfer. A wallet that reads Solana Pay links does this from the `solanaPay` link.",
            "Then call POST /api/v1/billing/confirm with {\"plan\": \"starter\"} or {\"plan\": \"pro\"}. Tadashi reads the payment on Solana and switches the plan on.",
            "Paid without the reference? Write to contact@perkos.xyz with the transaction signature.",
          ],
        }
      : { on: false, how: "Write to contact@perkos.xyz to pay for a plan." },
  };
}

/** Reads this key's payments on Solana and switches on the plan they cover. A payment is counted once, forever. */
export async function confirmPayment({ key, now, redisKey }: ApiContext, planId: PlanId, signature?: string) {
  const treasury = treasuryWallet();
  if (!treasury) throw new ApiError("payments-off");
  const plan = PLANS[planId];
  const lock = `tadashi:api:billing-lock:${key.id}`;
  if (!(await kv.setNx(lock, "1", 30))) throw new ApiError("busy", "A confirmation for this key is already running. Try again in a few seconds.", 5);
  try {
    const counted = async (sig: string) => Boolean(await kv.get(paidKey(sig)));
    const reference = payReference(key.id);
    const named = signature && !(await counted(signature)) ? await paymentIn(rpcRead, signature, reference, treasury) : null;
    const { payments: found, more } = signature ? { payments: named ? [named] : [], more: false } : await chainPayments(rpcRead, reference, treasury, { skip: counted });
    const credited: { signature: string; amountUsd: number; months: number }[] = [];
    const unmatched: { signature: string; amountUsd: number; why: string }[] = [];
    let record = (await freshKey(redisKey)) ?? key;
    for (const p of found) {
      const months = monthsFor(p.raw, plan.priceUsd);
      const amountUsd = toUsd(p.raw);
      if (months < 1) {
        unmatched.push({ signature: p.signature, amountUsd, why: `less than the ${plan.name} price of ${plan.priceUsd} USDC` });
        continue;
      }
      const paidUntil = extendPaidUntil(record.paidUntil, record.plan === planId, months, now);
      const entry = { at: now.toISOString(), keyId: key.id, name: key.name, plan: planId, months, amountUsd, signature: p.signature, paidUntil };
      // The signature is taken first: two confirmations at once can never count the same payment twice.
      if (!(await kv.setNxForever(paidKey(p.signature), JSON.stringify(entry)))) continue;
      record = { ...record, plan: planId, paidUntil };
      try {
        await saveKey(redisKey, record);
      } catch (err) {
        // Not switched on, so not counted either: the next confirmation finds the payment again.
        await kv.del(paidKey(p.signature)).catch(() => {});
        throw err;
      }
      await kv.push(PAYMENTS_LIST, JSON.stringify(entry));
      credited.push({ signature: p.signature, amountUsd, months });
    }
    return {
      credited,
      unmatched,
      ...status(record, now),
      message: credited.length
        ? `${plan.name} is on until ${record.paidUntil}.`
        : unmatched.length
          ? "A payment was found, but it doesn't cover this plan. Nothing was counted."
          : more
            ? "No new payment among the oldest transactions with this key's reference, and there are more than can be read at once. Send the payment's transaction signature too: {\"plan\": \"" + planId + "\", \"signature\": \"...\"}."
          : signature
            ? "That transaction is not a new finalized payment with this key's reference. Solana takes about 15 seconds to finalize a payment; then try again."
          : "No new payment with this key's reference was found. Solana takes about 15 seconds to finalize a payment; then try again.",
    };
  } finally {
    await kv.del(lock).catch(() => {});
  }
}
