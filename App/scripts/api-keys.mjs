#!/usr/bin/env node
// Creates, lists and switches off the API keys of the paid API. Talks to the same Redis as the app.
//
//   npm run api-keys -- create --name "Acme Wallet" --plan starter
//   npm run api-keys -- list
//   npm run api-keys -- usage k_1a2b3c4d
//   npm run api-keys -- plan k_1a2b3c4d pro              (a plan given by hand, without an end)
//   npm run api-keys -- paid k_1a2b3c4d --plan starter --months 1 --signature <tx>
//                                                        (a payment you checked yourself: the plan is on for 30 days a month)
//   npm run api-keys -- payments                         (every payment counted, by the API or by hand)
//   npm run api-keys -- disable k_1a2b3c4d      (enable undoes it)
//   npm run api-keys -- delete k_1a2b3c4d --yes (the key and its counters, for good)
//
// (npm run api-keys is: node --env-file=.env.local scripts/api-keys.mjs)
//
// A new key is printed once and never again: only its SHA-256 is stored. Give it to the customer over a private
// channel. Switching a key off takes up to 30 seconds to reach every server.
import { createHash, randomBytes } from "node:crypto";
import { extendPaidUntil } from "../lib/api/pay.ts";
import { isPlanId, KEY_PATTERN, KEY_PREFIX, monthOf, PLAN_IDS, PLANS } from "../lib/api/plans.ts";

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";

async function cmd(args) {
  const res = await fetch(URL_, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(args) });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  return (await res.json()).result;
}

const fail = (msg) => { console.error(msg); process.exit(1); };
const flag = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };

async function all() {
  const keys = (await cmd(["KEYS", "tadashi:apikey:*"])) ?? [];
  const out = [];
  for (const k of keys) {
    const raw = await cmd(["GET", k]);
    if (raw) out.push({ redisKey: k, ...JSON.parse(raw) });
  }
  return out.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

async function byId(id) {
  if (!/^k_[0-9a-f]{8}$/.test(id ?? "")) fail("Pass the key's id, like k_1a2b3c4d (see: list).");
  const found = (await all()).find((r) => r.id === id);
  if (!found) fail(`No key with id ${id}.`);
  return found;
}

const save = ({ redisKey, ...record }) => cmd(["SET", redisKey, JSON.stringify(record)]);
const paidText = (r) => (!r.paidUntil ? (r.plan === "trial" ? "" : "no end") : Date.parse(r.paidUntil) > Date.now() ? `paid to ${r.paidUntil.slice(0, 10)}` : `ENDED ${r.paidUntil.slice(0, 10)}`);
const monthUsed = async (id) => Number((await cmd(["GET", `tadashi:api:month:${id}:${monthOf(new Date())}`])) ?? 0);

const commands = {
  async create() {
    const name = (flag("name") ?? "").trim();
    const plan = flag("plan") ?? "trial";
    if (!/^[\w .,&'()-]{2,60}$/.test(name)) fail('Give the customer a short name: --name "Acme Wallet"');
    if (!isPlanId(plan)) fail(`--plan is one of: ${PLAN_IDS.join(", ")}`);
    const key = KEY_PREFIX + randomBytes(20).toString("hex");
    if (!KEY_PATTERN.test(key)) fail("Internal error: the key doesn't have the expected shape.");
    const record = { id: `k_${randomBytes(4).toString("hex")}`, name, plan, createdAt: new Date().toISOString() };
    const ok = await cmd(["SET", `tadashi:apikey:${createHash("sha256").update(key).digest("hex")}`, JSON.stringify(record), "NX"]);
    if (ok !== "OK") fail("Could not store the key. Nothing was created.");
    const p = PLANS[plan];
    console.log(`Created ${record.id} for "${name}" on ${p.name} (${p.perMonth} calls a month, ${p.perMinute} a minute).`);
    console.log("The key, shown this once:");
    console.log(key);
  },
  async list() {
    const rows = await all();
    if (!rows.length) return console.log("No keys yet.");
    for (const r of rows) console.log([r.id, r.plan.padEnd(7), r.disabled ? "off" : "on ", r.createdAt.slice(0, 10), paidText(r).padEnd(18), `${await monthUsed(r.id)}/${PLANS[r.plan].perMonth} this month`, r.name].join("  "));
  },
  async usage() {
    const r = await byId(process.argv[3]);
    console.log(`${r.id}  ${r.name}  ${r.plan}  ${r.disabled ? "off" : "on"}  ${paidText(r)}`);
    console.log(`This month: ${await monthUsed(r.id)} of ${PLANS[r.plan].perMonth}`);
    for (const k of ((await cmd(["KEYS", `tadashi:api:day:${r.id}:*`])) ?? []).sort()) console.log(`${k.split(":").pop()}  ${await cmd(["GET", k])}`);
  },
  async plan() {
    const r = await byId(process.argv[3]);
    const plan = process.argv[4];
    if (!isPlanId(plan)) fail(`The plan is one of: ${PLAN_IDS.join(", ")}`);
    await save({ ...r, plan, paidUntil: undefined });
    console.log(`${r.id} is now on ${PLANS[plan].name}, without an end.`);
  },
  async paid() {
    const r = await byId(process.argv[3]);
    const plan = flag("plan");
    const months = Number(flag("months") ?? 1);
    const signature = flag("signature");
    if (!isPlanId(plan) || PLANS[plan].priceUsd <= 0) fail("--plan is starter or pro");
    if (!Number.isInteger(months) || months < 1 || months > 24) fail("--months is a whole number from 1 to 24");
    if (!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature ?? "")) fail("--signature is the payment's transaction signature (so it can't be counted twice)");
    const now = new Date();
    const paidUntil = extendPaidUntil(r.paidUntil, r.plan === plan, months, now);
    const entry = { at: now.toISOString(), keyId: r.id, name: r.name, plan, months, amountUsd: PLANS[plan].priceUsd * months, signature, paidUntil, by: "hand" };
    if ((await cmd(["SET", `tadashi:api:paid:${signature}`, JSON.stringify(entry), "NX"])) !== "OK") fail("That payment was already counted. Nothing changed.");
    await save({ ...r, plan, paidUntil });
    await cmd(["RPUSH", "tadashi:api:payments", JSON.stringify(entry)]);
    console.log(`${r.id} (${r.name}) is on ${PLANS[plan].name} until ${paidUntil}.`);
  },
  async payments() {
    const rows = ((await cmd(["LRANGE", "tadashi:api:payments", 0, -1])) ?? []).map((x) => JSON.parse(x));
    if (!rows.length) return console.log("No payments yet.");
    for (const p of rows) console.log([p.at.slice(0, 16), p.keyId, p.plan.padEnd(7), `${p.months} mo`, `$${p.amountUsd}`, p.by === "hand" ? "by hand" : "on-chain", p.name, p.signature].join("  "));
    console.log(`Total: $${rows.reduce((s, p) => s + p.amountUsd, 0)} in ${rows.length} payment(s).`);
  },
  async disable() {
    const r = await byId(process.argv[3]);
    await save({ ...r, disabled: true });
    console.log(`${r.id} (${r.name}) is off. It stops working within 30 seconds.`);
  },
  async enable() {
    const r = await byId(process.argv[3]);
    const rest = { ...r };
    delete rest.disabled;
    await save(rest);
    console.log(`${r.id} (${r.name}) is on again.`);
  },
  async delete() {
    const r = await byId(process.argv[3]);
    if (!process.argv.includes("--yes")) fail(`This removes ${r.id} (${r.name}) and its usage counters for good. Run it again with --yes.`);
    const counters = [...((await cmd(["KEYS", `tadashi:api:day:${r.id}:*`])) ?? []), ...((await cmd(["KEYS", `tadashi:api:month:${r.id}:*`])) ?? []), ...((await cmd(["KEYS", `tadashi:api:min:${r.id}:*`])) ?? [])];
    await cmd(["DEL", r.redisKey, ...(r.wallet ? [`tadashi:apikeywallet:${r.wallet}`] : []), ...counters]);
    console.log(`Deleted ${r.id} (${r.name}) and ${counters.length} counter(s).`);
  },
};

const name = process.argv[2];
if (!URL_ || !TOKEN) fail("Redis is not configured. Run it as: npm run api-keys -- list   (it reads .env.local)");
if (!commands[name]) fail(`Commands: ${Object.keys(commands).join(", ")}. See the top of this file.`);
await commands[name]();
