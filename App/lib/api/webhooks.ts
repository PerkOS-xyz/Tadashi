import "server-only";
// Webhooks for paid API keys: when the hourly watch sees a rule change in a covered mint, each registered address
// gets one POST with the changes, signed with the key's own secret (HMAC-SHA256 of the raw body). One try, no retries:
// GET /api/v1/changes?since= is the way to catch up. Kept in Redis next to the keys.
import { createHmac, randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { freshKey, planInForce } from "@/lib/api/keys";
import type { MintChange } from "@/lib/mint-watch";
import { kv } from "@/lib/stores/redis";

export interface WebhookRecord {
  keyId: string;
  /** Where the API key itself lives (its SHA-256), to check it is still on and paid before each delivery. */
  redisKey: string;
  url: string;
  secret: string;
  createdAt: string;
  last?: { at: string; status: number | null; event: string };
}

const PREFIX = "tadashi:api:webhook:";
const recordKey = (keyId: string) => `${PREFIX}${keyId}`;

/** An https address on a public host name. No IP addresses, local names or odd ports: Tadashi only calls out. */
export function checkUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 500) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  if (!host.includes(".") || /^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[")) return null;
  if (/(^|\.)(localhost|local|internal|lan|home|corp|test|invalid|example)$/.test(host)) return null;
  if (u.port && u.port !== "443") return null;
  return u.toString();
}

/** A private, loopback, link-local or shared address: never called. */
export function privateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb") || (v.startsWith("::ffff:") && privateIp(v.slice(7)));
}

/** Every address the host name resolves to is public. */
async function publicHost(host: string): Promise<boolean> {
  const all = await lookup(host, { all: true }).catch(() => []);
  return all.length > 0 && all.every((a) => !privateIp(a.address));
}

export const sign = (secret: string, body: string) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

export async function readWebhook(keyId: string): Promise<WebhookRecord | null> {
  const raw = await kv.get(recordKey(keyId));
  try { return raw ? (JSON.parse(raw) as WebhookRecord) : null; } catch { return null; }
}

export async function saveWebhook(r: WebhookRecord) {
  await kv.setForever(recordKey(r.keyId), JSON.stringify(r));
}

export async function removeWebhook(keyId: string) {
  await kv.del(recordKey(keyId));
}

export const newSecret = () => `whsec_${randomBytes(24).toString("hex")}`;

/** One signed POST. Returns the HTTP status, or null if the address didn't answer in 5 seconds. */
export async function deliver(r: WebhookRecord, event: string, payload: object, now: Date): Promise<number | null> {
  const body = JSON.stringify({ event, at: now.toISOString(), ...payload });
  let status: number | null = null;
  try {
    if (!(await publicHost(new URL(r.url).hostname))) throw new Error("not a public address");
    const res = await fetch(r.url, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
      headers: { "content-type": "application/json", "user-agent": "Tadashi-Webhooks/1", "x-tadashi-event": event, "x-tadashi-signature": sign(r.secret, body) },
      body,
    });
    status = res.status;
  } catch {
    status = null;
  }
  await saveWebhook({ ...r, last: { at: now.toISOString(), status, event } });
  return status;
}

/** After the hourly watch: tell every paid key with a webhook what changed. Keys switched off or back on Trial are skipped. */
export async function notifyChanges(changes: MintChange[], now: Date): Promise<{ sent: number; skipped: number }> {
  if (!changes.length) return { sent: 0, skipped: 0 };
  const keys = await kv.keys(`${PREFIX}*`);
  let sent = 0, skipped = 0;
  await Promise.all(keys.map(async (k) => {
    const r = await readWebhook(k.slice(PREFIX.length));
    const key = r ? await freshKey(r.redisKey) : null;
    if (!r || !key || key.disabled || planInForce(key, now) === "trial") { skipped++; return; }
    await deliver(r, "rules.changed", { count: changes.length, changes }, now);
    sent++;
  }));
  return { sent, skipped };
}
