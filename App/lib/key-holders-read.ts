import "server-only";
// Reads who holds each key from Solana. An address is classified twice a day for the whole app (shared in Redis): holders
// rarely change, and the hourly watch already reports when a power appears or goes away. A read that failed is not kept.
import { PublicKey } from "@solana/web3.js";
import { cacheLife } from "next/cache";
import { mintAuthorities, rpcRead, type KeyRole } from "@/lib/adapters/solana-rpc";
import { KNOWN_PROGRAMS, onCurve, parseSquadsMultisig, SQUADS_V4, type Holder } from "@/lib/key-holders";
import { shared, type Policy } from "@/lib/shared-cache";
import { kv } from "@/lib/stores/redis";

const SYSTEM = "11111111111111111111111111111111";
// Programs that appear in almost every transaction and say nothing about who is in control.
const PLUMBING = new Set([SYSTEM, "ComputeBudget111111111111111111111111111111", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL", "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr", "KeccakSecp256k11111111111111111111111111111", "Ed25519SigVerify111111111111111111111111111", "Sysvar1nstructions1111111111111111111111111"]);

type Acc = { owner: string; data: [string, string] } | null;

const HOLDER: Policy = { fresh: 12 * 3600, keep: 7 * 86_400, waitMs: 6000, retry: 300 };

async function classify(address: string): Promise<Holder> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 3600, expire: 86_400 });
  return shared(kv, `tadashi:sol:holder:${address}`, HOLDER, () => readHolder(address));
}

/** Throws when something it needed could not be read: half an answer is never kept as a fact. */
async function readHolder(address: string): Promise<Holder> {
  const acc = (await rpcRead<{ value: Acc }>("getAccountInfo", [address, { encoding: "base64" }])).value;
  // An account owned by a program (not a wallet): that program is in control.
  if (acc && acc.owner !== SYSTEM) return { kind: "program", address, program: acc.owner === SQUADS_V4 ? null : acc.owner };
  // An address on the ed25519 curve has a private key: one key signs alone.
  if (onCurve(new PublicKey(address).toBytes())) return { kind: "single-key", address };
  // Off the curve: a program-derived address. Its recent transactions show which program signs for it.
  const sigs = await rpcRead<{ signature: string; err: unknown }[]>("getSignaturesForAddress", [address, { limit: 5 }]);
  const seen = new Set<string>();
  let unread = 0;
  for (const s of sigs.slice(0, 3)) {
    const tx = await rpcRead<{ transaction?: { message?: { instructions?: { programId: string; accounts?: string[] }[] } } } | null>("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1 }]).catch(() => { unread++; return null; });
    for (const ix of tx?.transaction?.message?.instructions ?? []) {
      if (ix.programId === SQUADS_V4) {
        // The Squads instruction carries the multisig account among its first accounts.
        const list = (ix.accounts ?? []).slice(0, 6);
        const accs = list.length ? (await rpcRead<{ value: Acc[] }>("getMultipleAccounts", [list, { encoding: "base64" }])).value : [];
        for (const a of accs) {
          const m = a?.owner === SQUADS_V4 ? parseSquadsMultisig(Buffer.from(a.data[0], "base64")) : null;
          if (m) return { kind: "multisig", address, threshold: m.threshold, members: m.members, timeLockSeconds: m.timeLockSeconds };
        }
        return { kind: "multisig", address, threshold: null, members: null, timeLockSeconds: null };
      }
      if (!PLUMBING.has(ix.programId)) seen.add(ix.programId);
    }
  }
  // Name the program only when it is one Tadashi knows; routers and other programs in the same transactions are not it.
  const known = [...seen].find((p) => KNOWN_PROGRAMS[p]) ?? null;
  if (!known && unread) throw new Error(`key holder ${address}: ${unread} transactions could not be read`);
  return { kind: "program", address, program: known };
}

/** Every key of a token and who holds it. Null when the mint itself could not be read. */
export async function keyHolders(mint: string): Promise<Partial<Record<KeyRole, Holder>> | null> {
  const auth = await mintAuthorities(mint).catch(() => null);
  if (!auth) return null;
  const out: Partial<Record<KeyRole, Holder>> = {};
  const unique = [...new Set(Object.values(auth).filter((a): a is string => Boolean(a)))];
  const classified = new Map(await Promise.all(unique.map(async (a) => [a, await classify(a).catch((): Holder => ({ kind: "unread", address: a }))] as const)));
  for (const [role, a] of Object.entries(auth) as [KeyRole, string | null][]) out[role] = a ? classified.get(a)! : { kind: "none" };
  return out;
}
