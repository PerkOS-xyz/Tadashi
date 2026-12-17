import "server-only";
// Agents without a wallet: an agent registers by itself ("anonymous"), gets a small guest credential for a day, and a
// person can adopt it by signing a message with their wallet. After that the agent picks up the wallet's free Trial key.
// The shape follows the agent registration protocol of auth.md (identity assertion, token endpoint, claim), as Nayori and
// PerkOS do. Opaque secrets are stored only as SHA-256, everything unclaimed disappears after a day, and nothing here
// can sign, buy or move anything.
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { claimMessage } from "@/lib/agents/claim-message";
import { ORIGIN } from "@/lib/agents/discovery";
import { keyRedisKey, type KeyRecord } from "@/lib/api/keys";
import { GUEST_PLAN, GUEST_SECONDS, KEY_PREFIX } from "@/lib/api/plans";
import { mintForWallet, oneAtATime, walletHasKey } from "@/lib/api/self-serve";
import { kv } from "@/lib/stores/redis";
import { verifyWalletMessage } from "@/lib/wallet-message";

export const SCOPE = "checks:read";
export const TOKEN_ENDPOINT = `${ORIGIN}/api/oauth/token`;
export const IDENTITY_ENDPOINT = `${ORIGIN}/api/agent/identity`;
export const CLAIM_ENDPOINT = `${ORIGIN}/api/agent/identity/claim`;
export const GRANT_ASSERTION = "urn:ietf:params:oauth:grant-type:jwt-bearer";
export const GRANT_CLAIM = "urn:workos:agent-auth:grant-type:claim";
/** Seconds between two polls of the claim. */
export const INTERVAL = 5;
/** New guest agents from one network address, and for everyone, in a day. */
export const GUESTS_PER_ADDRESS = 3;
export const GUESTS_PER_DAY = 200;

interface Registration { id: string; label: string; createdAt: number; codeHash: string; guestKey?: string }

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const regKey = (id: string) => `tadashi:agentreg:${id}`;
const claimKey = (token: string) => `tadashi:agentclaim:${sha(token)}`;
const ownerKey = (id: string) => `tadashi:agentowner:${id}`;
const secondsLeft = (r: Registration, now: Date) => Math.floor(r.createdAt / 1000) + GUEST_SECONDS - Math.floor(now.getTime() / 1000);

const secret = () => {
  const base = process.env.AGENT_IDENTITY_SECRET || process.env.CRON_SECRET;
  return base ? createHmac("sha256", base).update("tadashi-agent-identity").digest() : null;
};
export const agentRegistrationOn = () => secret() !== null;

// The identity assertion: a JWT this server signs and only this server reads (HS256). Its "typ" and audience keep it from
// being taken for anything else; it is never accepted by the API itself.
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const mac = (body: string, key: Buffer) => createHmac("sha256", key).update(body).digest("base64url");
function signAssertion(id: string, now: Date, seconds: number, key: Buffer) {
  const iat = Math.floor(now.getTime() / 1000);
  const body = `${b64({ alg: "HS256", typ: "agent-identity+jwt" })}.${b64({ iss: ORIGIN, sub: id, aud: TOKEN_ENDPOINT, iat, exp: iat + seconds })}`;
  return `${body}.${mac(body, key)}`;
}
function readAssertion(jwt: string, now: Date, key: Buffer): string | null {
  const parts = jwt.split(".");
  if (parts.length !== 3) return null;
  const good = Buffer.from(mac(`${parts[0]}.${parts[1]}`, key));
  const got = Buffer.from(parts[2]);
  if (good.length !== got.length || !timingSafeEqual(good, got)) return null;
  try {
    const h = JSON.parse(Buffer.from(parts[0], "base64url").toString()) as { alg?: string; typ?: string };
    const p = JSON.parse(Buffer.from(parts[1], "base64url").toString()) as { iss?: string; sub?: string; aud?: string; exp?: number };
    const ok = h.alg === "HS256" && h.typ === "agent-identity+jwt" && p.iss === ORIGIN && p.aud === TOKEN_ENDPOINT && typeof p.exp === "number" && p.exp * 1000 > now.getTime();
    return ok && typeof p.sub === "string" ? p.sub : null;
  } catch {
    return null;
  }
}

const LETTERS = "BCDFGHJKLMNPQRSTVWXZ"; // no vowels, no look-alikes
const newCode = () => { const c = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join(""); return `${c.slice(0, 4)}-${c.slice(4)}`; };
const normalCode = (s: string) => { const c = s.toUpperCase().replace(/[^A-Z]/g, ""); return `${c.slice(0, 4)}-${c.slice(4, 8)}`; };
export const cleanLabel = (s: unknown) => (typeof s === "string" ? s.replace(/[^\p{L}\p{N} .,&'()-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40) : "") || "AI agent";

const readReg = async (id: string): Promise<Registration | null> => {
  const raw = await kv.get(regKey(id));
  try { return raw ? (JSON.parse(raw) as Registration) : null; } catch { return null; }
};

/** A new agent. Null: too many today from here. */
export async function registerAgent(label: unknown, ip: string, now = new Date()) {
  const key = secret();
  if (!key) throw new Error("no secret");
  const day = now.toISOString().slice(0, 10);
  const [mine, all] = await Promise.all([
    kv.incr(`tadashi:agentday:${day}:${sha(`${day}:${ip}`).slice(0, 24)}`, 90_000),
    kv.incr(`tadashi:agentday:${day}:all`, 90_000),
  ]);
  if (mine > GUESTS_PER_ADDRESS || all > GUESTS_PER_DAY) return null;
  const id = `k_${randomBytes(4).toString("hex")}`;
  const claimToken = randomBytes(32).toString("base64url");
  const code = newCode();
  const reg: Registration = { id, label: cleanLabel(label), createdAt: now.getTime(), codeHash: sha(`${id}:${code}`) };
  await kv.set(regKey(id), JSON.stringify(reg), GUEST_SECONDS);
  await kv.set(claimKey(claimToken), id, GUEST_SECONDS);
  const page = `${ORIGIN}/agents/claim`; // goes on to the visitor's language; the fragment survives the redirect
  return {
    registration_id: id,
    identity_type: "anonymous",
    label: reg.label,
    identity_assertion: signAssertion(id, now, GUEST_SECONDS, key),
    assertion_expires_in: GUEST_SECONDS,
    claim_token: claimToken,
    user_code: code,
    verification_uri: page,
    claim_url: `${page}#${claimToken}`, // in the fragment: it never reaches a server log
    expires_in: GUEST_SECONDS,
    interval: INTERVAL,
  };
}

export type TokenAnswer =
  | { ok: true; access_token: string; expires_in?: number; plan: string; callsPerMonth: number; callsPerMinute: number }
  | { ok: false; error: "invalid_grant" | "authorization_pending" | "slow_down" | "expired_token" };

/** Identity assertion → a guest key. Asking again gives a new one for the same agent: same count, and the old one stops. */
export async function exchangeAssertion(assertion: string, now = new Date()): Promise<TokenAnswer> {
  const key = secret();
  const id = key ? readAssertion(assertion, now, key) : null;
  const reg = id ? await readReg(id) : null;
  if (!reg) return { ok: false, error: "invalid_grant" };
  const left = secondsLeft(reg, now);
  // Once a person adopted it, the agent uses the claim grant: the guest access is over.
  if (left <= 0 || (await kv.get(ownerKey(reg.id)))) return { ok: false, error: "invalid_grant" };
  const raw = KEY_PREFIX + randomBytes(20).toString("hex");
  const record: KeyRecord = { id: reg.id, name: `guest ${reg.label}`, plan: "trial", createdAt: now.toISOString(), guest: true };
  const redisKey = keyRedisKey(raw);
  await kv.set(redisKey, JSON.stringify(record), left);
  await kv.set(regKey(reg.id), JSON.stringify({ ...reg, guestKey: redisKey }), left);
  if (reg.guestKey) await kv.del(reg.guestKey);
  return { ok: true, access_token: raw, expires_in: left, plan: GUEST_PLAN.id, callsPerMonth: GUEST_PLAN.perMonth, callsPerMinute: GUEST_PLAN.perMinute };
}

type Found = { ok: true; reg: Registration; code: string } | { ok: false; error: "expired" | "wrong-code" | "claimed" };
async function findClaim(token: string, code: string): Promise<Found> {
  const id = /^[\w-]{43}$/.test(token) ? await kv.get(claimKey(token)) : null;
  const reg = id ? await readReg(id) : null;
  if (!reg) return { ok: false, error: "expired" };
  const c = normalCode(code);
  if (sha(`${reg.id}:${c}`) !== reg.codeHash) return { ok: false, error: "wrong-code" };
  if (await kv.get(ownerKey(reg.id))) return { ok: false, error: "claimed" };
  return { ok: true, reg, code: c };
}

/** What a person sees before adopting: which agent it is. */
export async function claimInfo(token: string, code: string) {
  const f = await findClaim(token, code);
  return !f.ok ? f : { ok: true as const, registration_id: f.reg.id, label: f.reg.label, user_code: f.code };
}

/** The person adopts the agent with their wallet's signature. */
export async function completeClaim(input: { token: string; code: string; address: string; message: string; signature: string }, now = new Date()) {
  const f = await findClaim(input.token, input.code);
  if (!f.ok) return f;
  const { reg, code } = f;
  if (!verifyWalletMessage(input.address, input.message, input.signature, (t) => claimMessage({ label: reg.label, id: reg.id, code, address: input.address, isoTime: t }), now.getTime()))
    return { ok: false as const, error: "bad-signature" as const };
  if (await walletHasKey(input.address)) return { ok: false as const, error: "key-exists" as const };
  // Whoever signs first adopts it.
  if (!(await kv.setNx(ownerKey(reg.id), input.address, GUEST_SECONDS))) return { ok: false as const, error: "claimed" as const };
  return { ok: true as const, registration_id: reg.id, label: reg.label };
}

/** The agent asks whether it was adopted; if so it gets the wallet's free Trial key, once. */
export async function pollClaim(token: string, now = new Date()): Promise<TokenAnswer> {
  const id = /^[\w-]{43}$/.test(token) ? await kv.get(claimKey(token)) : null;
  const reg = id ? await readReg(id) : null;
  if (!reg || secondsLeft(reg, now) <= 0) return { ok: false, error: "expired_token" };
  if (!(await kv.setNx(`tadashi:agentpoll:${reg.id}`, "1", INTERVAL - 1))) return { ok: false, error: "slow_down" };
  const wallet = await kv.get(ownerKey(reg.id));
  if (!wallet) return { ok: false, error: "authorization_pending" };
  const once = `tadashi:agentdone:${reg.id}`;
  if (!(await kv.setNx(once, "1", GUEST_SECONDS))) return { ok: false, error: "invalid_grant" };
  try {
    const got = await oneAtATime(wallet, async () => ({ made: await mintForWallet(wallet, now, { id: reg.id, name: `agent ${reg.label}` }) }));
    if (!got) { await kv.del(once); return { ok: false, error: "slow_down" }; } // the wallet is changing its key this second
    const { made } = got;
    if (!made) return { ok: false, error: "invalid_grant" }; // the wallet took its key some other way in the meantime
    await Promise.all([claimKey(token), regKey(reg.id), ...(reg.guestKey ? [reg.guestKey] : [])].map((k) => kv.del(k).catch(() => {})));
    return { ok: true, access_token: made.key, plan: made.plan.id, callsPerMonth: made.plan.perMonth, callsPerMinute: made.plan.perMinute };
  } catch (err) {
    await kv.del(once).catch(() => {});
    throw err;
  }
}

/** RFC 9728: the API is a resource that takes a bearer credential, and who gives them out. */
export const protectedResource = () => ({
  resource: ORIGIN,
  authorization_servers: [ORIGIN],
  scopes_supported: [SCOPE],
  bearer_methods_supported: ["header"],
  resource_name: "Tadashi API",
  resource_documentation: `${ORIGIN}/auth.md`,
});

/** RFC 8414, with the agent_auth block of the agent registration protocol. Only what exists. */
export const authorizationServer = () => ({
  issuer: ORIGIN,
  token_endpoint: TOKEN_ENDPOINT,
  grant_types_supported: [GRANT_ASSERTION, GRANT_CLAIM],
  response_types_supported: [],
  token_endpoint_auth_methods_supported: ["none"],
  scopes_supported: [SCOPE],
  service_documentation: `${ORIGIN}/auth.md`,
  agent_auth: {
    skill: `${ORIGIN}/auth.md`,
    // Two names for the same addresses: the protocol's and the one readiness scanners read.
    identity_endpoint: IDENTITY_ENDPOINT,
    register_uri: IDENTITY_ENDPOINT,
    claim_endpoint: CLAIM_ENDPOINT,
    claim_uri: CLAIM_ENDPOINT,
    identity_types_supported: ["anonymous"],
    anonymous: {
      credential_types_supported: ["urn:ietf:params:oauth:token-type:access_token"],
      grant_types_supported: [GRANT_ASSERTION, GRANT_CLAIM],
    },
    token_endpoint: TOKEN_ENDPOINT,
    documentation: `${ORIGIN}/auth.md`,
  },
});
