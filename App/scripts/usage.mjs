#!/usr/bin/env node
// What Tadashi spends on outside services, as counted by lib/meter.ts. Reads only; prints no keys.
//
//   npm run usage              (today, the month, and what each kind of call used)
//   npm run usage -- --days 14 (one line per day)
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
if (!URL_ || !TOKEN) { console.error("Redis is not configured. Run it as: npm run usage"); process.exit(1); }

async function cmd(args) {
  const res = await fetch(URL_, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(args) });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  return (await res.json()).result;
}
const hash = async (key) => {
  const r = (await cmd(["HGETALL", key])) ?? [];
  const pairs = Array.isArray(r) ? r.flatMap((v, i) => (i % 2 ? [] : [[v, r[i + 1]]])) : Object.entries(r);
  return Object.fromEntries(pairs.map(([k, v]) => [k, Number(v)]));
};
const n = (x) => (x ?? 0).toLocaleString("en-US");
const SERVICES = ["coingecko", "claude", "elevenlabs", "jupiter", "geckoterminal", "solana", "x402", "door"];
const UNIT = { coingecko: (u) => `${n(u)} credits`, claude: (u) => `$${((u ?? 0) / 1e6).toFixed(4)}`, elevenlabs: (u) => `${n(u)} characters` };
const now = new Date();
const day = (back = 0) => new Date(now.getTime() - back * 86_400_000).toISOString().slice(0, 10);

const i = process.argv.indexOf("--days");
if (i > 0) {
  const days = Math.min(90, Math.max(1, Number(process.argv[i + 1]) || 7));
  console.log(["day".padEnd(12), ...SERVICES.map((s) => s.padStart(15))].join(""));
  for (let d = 0; d < days; d++) {
    const rows = await Promise.all(SERVICES.map((s) => hash(`tadashi:use:${s}:${day(d)}`)));
    console.log([day(d).padEnd(12), ...rows.map((r) => n(r.calls).padStart(15))].join(""));
  }
} else {
  const health = await fetch("https://www.tadashi.app/api/health").then((r) => r.json()).catch(() => null);
  const used = health?.checks?.budgets?.used ?? {};
  for (const s of SERVICES) {
    const [d, m] = await Promise.all([hash(`tadashi:use:${s}:${day()}`), hash(`tadashi:use:${s}:${day().slice(0, 7)}`)]);
    const unit = UNIT[s];
    console.log(`\n${s.toUpperCase()}`);
    console.log(`  today  ${n(d.calls)} calls${unit ? `, ${unit(d.units)}` : ""}${d.blocked ? `, ${n(d.blocked)} stopped by the budget` : ""}`);
    console.log(`  month  ${n(m.calls)} calls${unit ? `, ${unit(m.units)}` : ""}${used[s] ? `  (${used[s].percent}% of the tightest budget)` : ""}`);
    for (const [k, v] of Object.entries(d).filter(([k]) => k.startsWith("what ")).sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`         ${n(v).padStart(8)}  ${k.slice(5)}`);
    const fails = Object.entries(d).filter(([k]) => k.startsWith("fail "));
    if (fails.length) console.log(`         failed today: ${fails.map(([k, v]) => `${k.slice(5)} ×${n(v)}`).join(", ")}`);
  }
  const paid = ((await cmd(["LRANGE", "tadashi:x402:payments", "0", "-1"])) ?? []).map((x) => JSON.parse(x));
  console.log(`\nCALLS PAID ONE BY ONE (x402)\n  ${n(paid.length)} in all, $${(paid.reduce((t, p) => t + Number(p.amount), 0) / 1e6).toFixed(2)}${paid.length ? `, the last one ${paid.at(-1).at.slice(0, 16)}` : ""}`);
  const reports = ((await cmd(["LRANGE", "tadashi:use:coingecko:reports", "-2", "-1"])) ?? []).map((x) => JSON.parse(x));
  const last = reports.at(-1);
  console.log("\nCOINGECKO'S OWN COUNT (its limit is per account, across all its keys)");
  if (!last) console.log("  none yet: it only answers while the account has credits");
  else {
    console.log(`  ${last.at.slice(0, 16)}  plan ${last.plan}: the account used ${n(last.accountUsed)} of ${n(last.accountCredit)}; this key, ${n(last.keyUsed)}; Tadashi counted ${n(last.counted)}`);
    if (reports.length === 2) {
      const [a, b] = reports;
      const mins = Math.round((Date.parse(b.at) - Date.parse(a.at)) / 60_000);
      console.log(`  last ${mins} min: the account +${n(b.accountUsed - a.accountUsed)}, this key +${n(b.keyUsed - a.keyUsed)}, Tadashi +${n(b.counted - a.counted)}`);
    }
  }
}
