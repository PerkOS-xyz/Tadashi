// Paying for a plan in USDC on Solana. The customer sends USDC to Tadashi's treasury wallet with a payment
// reference that belongs to their key (the Solana Pay way: one extra read-only account on the transfer). Tadashi
// then reads the payment on Solana and switches the plan on. Tadashi never holds a customer's funds or keys.
// Pure and without app imports, so the same code can be run against any Solana node in a test.
import { createHash } from "node:crypto";

export const USDC_MAINNET = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDC_DECIMALS = 6;
/** What one payment of a plan's price buys. Nothing renews by itself. */
export const DAYS_PER_PAYMENT = 30;

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Bytes as base58, the way Solana writes addresses. */
export function base58(bytes: Uint8Array): string {
  let n = BigInt(0);
  for (const b of bytes) n = n * BigInt(256) + BigInt(b);
  let out = "";
  for (; n > BigInt(0); n /= BigInt(58)) out = ALPHABET[Number(n % BigInt(58))] + out;
  for (const b of bytes) {
    if (b !== 0) break;
    out = "1" + out;
  }
  return out;
}

export const isAddress = (a: unknown): a is string => typeof a === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);

/**
 * The payment reference of a key: 32 bytes derived from the key's public id, written as an address. Nobody owns it;
 * it only marks a transfer. Paying with someone else's reference pays for their key, so it needs no secret.
 */
export const payReference = (keyId: string) => base58(createHash("sha256").update(`tadashi-api-pay:${keyId}`).digest());

/** A Solana Pay transfer request: wallets that read these build the transfer with the reference in it. */
export function solanaPayUrl(o: { recipient: string; amountUsd: number; reference: string; mint?: string; label: string; message: string; memo: string }): string {
  const q = new URLSearchParams({ amount: String(o.amountUsd), "spl-token": o.mint ?? USDC_MAINNET, reference: o.reference, label: o.label, message: o.message, memo: o.memo });
  return `solana:${o.recipient}?${q.toString().replaceAll("+", "%20")}`;
}

interface TokenBalance { mint?: string; owner?: string; uiTokenAmount?: { amount?: string } }
export interface ParsedTx { blockTime?: number | null; transaction?: { message?: { accountKeys?: ({ pubkey: string } | string)[] } }; meta?: { err?: unknown; preTokenBalances?: TokenBalance[]; postTokenBalances?: TokenBalance[] } | null }

/**
 * How much of `mint` the wallet `owner` received in a transaction, in the token's smallest unit: its balance after
 * minus its balance before. Zero for a failed transaction or one that could not be read.
 */
export function tokenReceived(tx: ParsedTx | null | undefined, owner: string, mint: string): bigint {
  if (!tx?.meta || tx.meta.err) return BigInt(0);
  const sum = (rows: TokenBalance[] | undefined) =>
    (rows ?? []).filter((r) => r.owner === owner && r.mint === mint).reduce((s, r) => s + BigInt(r.uiTokenAmount?.amount ?? "0"), BigInt(0));
  const delta = sum(tx.meta.postTokenBalances) - sum(tx.meta.preTokenBalances);
  return delta > BigInt(0) ? delta : BigInt(0);
}

export const toUsd = (raw: bigint) => Number(raw) / 10 ** USDC_DECIMALS;

/** How many payments of `priceUsd` an amount covers. A cent short is zero: the price is the price. */
export function monthsFor(raw: bigint, priceUsd: number): number {
  if (priceUsd <= 0) return 0;
  return Number(raw / BigInt(Math.round(priceUsd * 10 ** USDC_DECIMALS)));
}

/**
 * When the paid time ends after `months` more payments. Time left on the same plan is kept and added to;
 * a payment for a different plan starts that plan now.
 */
export function extendPaidUntil(current: string | undefined, samePlan: boolean, months: number, now: Date): string {
  const left = samePlan && current ? Date.parse(current) : NaN;
  const start = Number.isFinite(left) && left > now.getTime() ? left : now.getTime();
  return new Date(start + months * DAYS_PER_PAYMENT * 86_400_000).toISOString();
}

export type RpcRead = <T>(method: string, params: unknown[]) => Promise<T>;
export interface ChainPayment { signature: string; raw: bigint; blockTime: number | null }

const FULL = { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "finalized" };

/**
 * The finalized transactions that carry `reference` and in which `treasury` received `mint`, oldest first.
 * Reads Solana through `read`; a node that doesn't answer makes it throw, never return "no payments".
 * Anyone can put a reference they have seen on transactions of their own that pay nothing. Those come after the payment
 * they copied it from, so reading from the oldest finds the payment first; `more` says some were left unread.
 */
export async function chainPayments(read: RpcRead, reference: string, treasury: string, o: { mint?: string; limit?: number; reads?: number; skip?: (signature: string) => Promise<boolean> } = {}): Promise<{ payments: ChainPayment[]; more: boolean }> {
  const mint = o.mint ?? USDC_MAINNET;
  const sigs = await read<{ signature: string; err: unknown }[]>("getSignaturesForAddress", [reference, { limit: o.limit ?? 1000, commitment: "finalized" }]);
  const out: ChainPayment[] = [];
  let reads = 0;
  for (const s of (sigs ?? []).filter((x) => !x.err).reverse()) {
    // A payment already counted is not read again.
    if (await o.skip?.(s.signature)) continue;
    if (reads++ >= (o.reads ?? 40)) return { payments: out, more: true };
    const tx = await read<ParsedTx | null>("getTransaction", [s.signature, FULL]);
    const raw = tokenReceived(tx, treasury, mint);
    if (raw > BigInt(0)) out.push({ signature: s.signature, raw, blockTime: tx?.blockTime ?? null });
  }
  return { payments: out, more: false };
}

/** The payment in one transaction the customer names, only if it carries `reference`: nobody can claim another key's. */
export async function paymentIn(read: RpcRead, signature: string, reference: string, treasury: string, mint = USDC_MAINNET): Promise<ChainPayment | null> {
  const tx = await read<ParsedTx | null>("getTransaction", [signature, FULL]);
  const keys = (tx?.transaction?.message?.accountKeys ?? []).map((k) => (typeof k === "string" ? k : k.pubkey));
  if (!keys.includes(reference)) return null;
  const raw = tokenReceived(tx, treasury, mint);
  return raw > BigInt(0) ? { signature, raw, blockTime: tx?.blockTime ?? null } : null;
}
