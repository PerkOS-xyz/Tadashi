import "server-only";
// Free Trial keys without anyone in between: a wallet signs a message and gets one key. One per wallet. The key is
// shown once (only its SHA-256 is stored), so a wallet that lost it asks for a new one: same id, plan and usage, and
// the old one stops working.
import { createHash, randomBytes } from "node:crypto";
import { freshKey, keyRedisKey, saveKey, type KeyRecord } from "@/lib/api/keys";
import { keyMessage } from "@/lib/api/key-message";
import { KEY_PREFIX } from "@/lib/api/plans";
import { kv } from "@/lib/stores/redis";
import { verifyWalletMessage } from "@/lib/wallet-message";

/** New keys one network address can get in a day: someone could make many wallets. */
export const PER_ADDRESS_A_DAY = 3;
/** New keys for everyone in a day: a brake if it's abused, far above real demand. */
export const PER_DAY = 200;

const walletKey = (wallet: string) => `tadashi:apikeywallet:${wallet}`;
const short = (w: string) => `${w.slice(0, 4)}…${w.slice(-4)}`;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export type SelfServe =
  | { ok: true; key: string; record: KeyRecord; replaced: boolean }
  | { ok: false; code: "bad-signature" | "already-used" | "key-exists" | "key-disabled" | "daily-limit"; id?: string };

export async function selfServeKey(input: { address: string; message: string; signature: string; replace: boolean; ip: string }, now = new Date()): Promise<SelfServe> {
  const { address, message, signature, replace, ip } = input;
  if (!verifyWalletMessage(address, message, signature, (t) => keyMessage(address, t, replace), now.getTime())) return { ok: false, code: "bad-signature" };
  // A signature works once: someone who saw it can't repeat it.
  if (!(await kv.setNx(`tadashi:keysig:${sha(signature)}`, "1", 660))) return { ok: false, code: "already-used" };

  const oldRedisKey = await kv.get(walletKey(address));
  const old = oldRedisKey ? await freshKey(oldRedisKey) : null;
  if (old?.disabled) return { ok: false, code: "key-disabled", id: old.id };
  if (old && !replace) return { ok: false, code: "key-exists", id: old.id };

  const raw = KEY_PREFIX + randomBytes(20).toString("hex");
  const redisKey = keyRedisKey(raw);
  if (old && oldRedisKey) {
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

  // The wallet is taken first, so two requests at once can't get two keys. A leftover from a deleted key is replaced.
  if (oldRedisKey) await kv.setForever(walletKey(address), redisKey);
  else if (!(await kv.setNxForever(walletKey(address), redisKey))) return { ok: false, code: "key-exists" };
  const record: KeyRecord = { id: `k_${randomBytes(4).toString("hex")}`, name: `wallet ${short(address)}`, plan: "trial", createdAt: now.toISOString(), wallet: address };
  try {
    await saveKey(redisKey, record);
  } catch (err) {
    await kv.del(walletKey(address)).catch(() => {});
    throw err;
  }
  return { ok: true, key: raw, record, replaced: false };
}
