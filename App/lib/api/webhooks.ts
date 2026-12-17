import "server-only";
// Webhooks for paid API keys: when the hourly watch sees a rule change in a covered mint, each registered address
// gets one POST with the changes, signed with the key's own secret (HMAC-SHA256 of the raw body). One try, no retries:
// GET /api/v1/changes?since= is the way to catch up. Kept in Redis next to the keys.
import { createHmac, randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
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

// One list per kind: in a shared one, "::ffff:0:0/96" would match every plain IPv4 address.
const NOT_PUBLIC = { 4: new BlockList(), 6: new BlockList() };
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) NOT_PUBLIC[4].addSubnet(net, bits, "ipv4");
// Every IPv4 written as IPv6 is refused too: a public host has no reason to answer with one.
for (const [net, bits] of [["::", 96], ["::ffff:0:0", 96], ["64:ff9b::", 96], ["64:ff9b:1::", 48], ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8]] as const) NOT_PUBLIC[6].addSubnet(net, bits, "ipv6");

/** A private, loopback, link-local or shared address (or not an address at all): never called. */
export function privateIp(ip: string): boolean {
  const kind = isIP(ip);
  return kind === 4 ? NOT_PUBLIC[4].check(ip, "ipv4") : kind === 6 ? NOT_PUBLIC[6].check(ip, "ipv6") : true;
}

type Resolve = (host: string) => Promise<{ address: string; family: number }[]>;
/**
 * The name lookup of the connection itself: it only ever hands over public addresses. Looking the name up first and
 * connecting after would not do, because a name can answer something else the second time.
 */
export const publicLookup = (resolve: Resolve = (host) => lookup(host, { all: true })): LookupFunction => (host, options, done) => {
  resolve(host).then(
    (all) => {
      if (!all.length || all.some((a) => privateIp(a.address))) return done(new Error("not a public address"), "", 0);
      if (options.all) return done(null, all as never);
      done(null, all[0].address, all[0].family);
    },
    (err) => done(err as Error, "", 0),
  );
};

/** Sends the POST and returns the status. Redirects are not followed and the answer's body is not read. */
function post(url: string, headers: Record<string, string>, body: string): Promise<number | null> {
  return new Promise((ok, no) => {
    const req = request(url, { method: "POST", headers: { ...headers, "content-length": String(Buffer.byteLength(body)) }, lookup: publicLookup(), agent: false, signal: AbortSignal.timeout(5000) }, (res) => {
      ok(res.statusCode ?? null);
      res.destroy();
    });
    req.on("error", no);
    req.end(body);
  });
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
    status = await post(r.url, { "content-type": "application/json", "user-agent": "Tadashi-Webhooks/1", "x-tadashi-event": event, "x-tadashi-signature": sign(r.secret, body) }, body);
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
