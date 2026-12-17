import "server-only";
// Free Trial keys without anyone in between: a wallet signs a message and gets one key. One per wallet. The key is
// shown once (only its SHA-256 is stored), so a wallet that lost it asks for a new one: same id, plan and usage, and
// the old one stops working.
import { createHash, randomBytes } from "node:crypto";
import { freshKey, keyRedisKey, saveKey, type KeyRecord } from "@/lib/api/keys";
import { keyMessage } from "@/lib/api/key-message";
import { KEY_PREFIX, PLANS } from "@/lib/api/plans";
import { kv } from "@/lib/stores/redis";
import { signedOnce, verifyWalletMessage } from "@/lib/wallet-message";

/** New keys one network address can get in a day: someone could make many wallets. */
export const PER_ADDRESS_A_DAY = 3;
/** New keys for everyone in a day: a brake if it's abused, far above real demand. */
export const PER_DAY = 200;

const walletKey = (wallet: string) => `tadashi:apikeywallet:${wallet}`;
const short = (w: string) => `${w.slice(0, 4)}…${w.slice(-4)}`;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export type SelfServe =
  | { ok: true; key: string; record: KeyRecord; replaced: boolean }
  | { ok: false; code: "bad-signature" | "already-used" | "busy" | "key-exists" | "key-disabled" | "daily-limit"; id?: string };

/**
 * One change to a wallet's key at a time, across every server: two requests at once would each make a key, and the one
 * nobody points to would keep working after being replaced. Null: another change is going on.
 */
export async function oneAtATime<T>(wallet: string, work: () => Promise<T>): Promise<T | null> {
  const lock = `tadashi:keylock:${wallet}`;
  const mine = randomBytes(8).toString("hex");
  if (!(await kv.setNx(lock, mine, 60))) return null;
  try {
    return await work();
  } finally {
    if ((await kv.get(lock).catch(() => null)) === mine) await kv.del(lock).catch(() => {});
  }
}

export async function selfServeKey(input: { address: string; message: string; signature: string; replace: boolean; ip: string }, now = new Date()): Promise<SelfServe> {
  const { address, message, signature, replace } = input;
  if (!verifyWalletMessage(address, message, signature, (t) => keyMessage(address, t, replace), now.getTime())) return { ok: false, code: "bad-signature" };
  // A signature works once: someone who saw it can't repeat it.
  if (!(await kv.setNx(`tadashi:keysig:${signedOnce(address, message)}`, "1", 660))) return { ok: false, code: "already-used" };
  return (await oneAtATime(address, () => giveKey(address, replace, input.ip, now))) ?? { ok: false, code: "busy" };
}

async function giveKey(address: string, replace: boolean, ip: string, now: Date): Promise<SelfServe> {
  const oldRedisKey = await kv.get(walletKey(address));
  const old = oldRedisKey ? await freshKey(oldRedisKey) : null;
  if (old?.disabled) return { ok: false, code: "key-disabled", id: old.id };
  if (old && !replace) return { ok: false, code: "key-exists", id: old.id };

  if (old && oldRedisKey) {
    const raw = KEY_PREFIX + randomBytes(20).toString("hex");
    const redisKey = keyRedisKey(raw);
    const record = { ...old, wallet: address };
    await saveKey(redisKey, record);
    await kv.setForever(walletKey(address), redisKey);
    await kv.del(oldRedisKey);
    return { ok: true, key: raw, record, replaced: true };
  }

  const day = now.toISOString().slice(0, 10);
  const [mine, all] = await Promise.all([
    kv.incr(`tadashi:keyday:${day}:${sha(`${day}:${ip}`).slice(0, 24)}`, 90_000), // the address itself is not stored
    kv.incr(`tadashi:keyday:${day}:all`, 90_000),
  ]);
  if (mine > PER_ADDRESS_A_DAY || all > PER_DAY) return { ok: false, code: "daily-limit" };

  const made = await mintForWallet(address, now);
  return made ? { ok: true, key: made.key, record: made.record, replaced: false } : { ok: false, code: "key-exists" };
}

/** Whether the wallet has a key already (one that was switched off counts). */
export async function walletHasKey(wallet: string): Promise<boolean> {
  const at = await kv.get(walletKey(wallet));
  return at ? (await freshKey(at)) !== null : false;
}

/** Makes the wallet's Trial key. Null: it has one. Who may ask is decided by the caller, who calls it inside `oneAtATime`. */
export async function mintForWallet(wallet: string, now: Date, who: { id?: string; name?: string } = {}) {
  const raw = KEY_PREFIX + randomBytes(20).toString("hex");
  const redisKey = keyRedisKey(raw);
  // The wallet is taken first, so two requests at once can't get two keys. A leftover from a deleted key is replaced.
  if (!(await kv.setNxForever(walletKey(wallet), redisKey))) {
    if (await walletHasKey(wallet)) return null;
    await kv.setForever(walletKey(wallet), redisKey);
  }
  const record: KeyRecord = { id: who.id ?? `k_${randomBytes(4).toString("hex")}`, name: who.name ?? `wallet ${short(wallet)}`, plan: "trial", createdAt: now.toISOString(), wallet };
  try {
    await saveKey(redisKey, record);
  } catch (err) {
    await kv.del(walletKey(wallet)).catch(() => {});
    throw err;
  }
  return { key: raw, record, plan: PLANS.trial };
}
