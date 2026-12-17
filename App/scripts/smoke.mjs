#!/usr/bin/env node
// Smoke test of a running Tadashi: the pages, the check, the share cards, the APIs and a real receipt, end to end.
// Read-only by default. Usage:
//   node scripts/smoke.mjs                      → https://www.tadashi.app
//   node scripts/smoke.mjs http://localhost:3000
//   node scripts/smoke.mjs --receipt            → also creates one real receipt and verifies it (writes to the store and to Solana)
//   TADASHI_API_KEY=tds_… node scripts/smoke.mjs → also checks the paid API's real answers (4 calls counted on that key)
import { createHash } from "node:crypto";

const args = process.argv.slice(2);
const BASE = (args.find((a) => a.startsWith("http")) ?? "https://www.tadashi.app").replace(/\/$/, "");
const MAKE_RECEIPT = args.includes("--receipt");
const SAMPLE_RECEIPT = "a25a4a83ec70";
const TICKERS = ["NVDA", "TSLA", "AAPL", "SPY", "COIN", "MSTR", "GOOGL", "AMZN", "META", "HOOD"];

let failed = 0;
let warned = 0;
const ok = (name, detail = "") => console.log(`  ok    ${name}${detail ? "  · " + detail : ""}`);
const fail = (name, detail = "") => { failed++; console.log(`  FAIL  ${name}${detail ? "  · " + detail : ""}`); };
const warn = (name, detail = "") => { warned++; console.log(`  warn  ${name}${detail ? "  · " + detail : ""}`); };
const check = (cond, name, detail = "") => (cond ? ok(name, detail) : fail(name, detail));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const sha256 = (s) => createHash("sha256").update(s).digest("hex");

// A browser's name, new on each run: the day's free pages (lib/door.ts) are counted per browser. The data routes answer
// Tadashi's own pages, so it also says what a browser says on them.
const BROWSER = { "user-agent": `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Check/${Date.now()}`, "sec-fetch-site": "same-origin" };
async function get(path, init) {
  const res = await fetch(BASE + path, { redirect: "manual", ...init, headers: { ...BROWSER, ...init?.headers } });
  const type = res.headers.get("content-type") ?? "";
  const body = type.startsWith("image/") ? Buffer.from(await res.arrayBuffer()) : await res.text();
  return { status: res.status, type, body, headers: res.headers };
}
const json = async (path, init) => { const r = await get(path, init); try { return { ...r, data: JSON.parse(r.body) }; } catch { return { ...r, data: null }; } };

async function section(title, fn) {
  console.log(`\n${title}`);
  try { await fn(); } catch (e) { fail(title, String(e?.message ?? e)); }
}

console.log(`Tadashi smoke test → ${BASE}`);

await section("Pages", async () => {
  const en = await get("/en");
  check(en.status === 200 && en.body.includes("Check a stock on Solana"), "landing in English", `HTTP ${en.status}`);
  const es = await get("/es");
  check(es.status === 200 && es.body.includes("Revisa una acción en Solana"), "landing in Spanish", `HTTP ${es.status}`);
  check(!/(^|[^a-záéíóúñ])versi[oó]n(es)?([^a-záéíóúñ]|$)/i.test(unescape(es.body).replace(/<script[\s\S]*?<\/script>/g, "")), 'the word "versión" is gone from the Spanish landing');
  const pt = await get("/pt");
  check(pt.status === 200 && pt.body.includes('lang="pt"'), "landing in Portuguese", `HTTP ${pt.status}`);
  const rootPt = await get("/", { headers: { "accept-language": "pt-BR,pt;q=0.9,en;q=0.8" } });
  check((rootPt.headers.get("location") ?? "").endsWith("/pt"), "/ sends a Portuguese browser to /pt", `HTTP ${rootPt.status}`);
  const ja = await get("/ja");
  check(ja.status === 200 && ja.body.includes('lang="ja"'), "landing in Japanese", `HTTP ${ja.status}`);
  const rootJa = await get("/", { headers: { "accept-language": "ja-JP,ja;q=0.9,en;q=0.8" } });
  check((rootJa.headers.get("location") ?? "").endsWith("/ja"), "/ sends a Japanese browser to /ja", `HTTP ${rootJa.status}`);
  const ogJa = await get("/ja/s/NVDA/opengraph-image");
  check(ogJa.status === 200 && (ogJa.headers.get("content-type") ?? "").includes("image/png"), "share card in Japanese", `HTTP ${ogJa.status}`);
  const root = await get("/", { headers: { "accept-language": "es-MX,es;q=0.9" } });
  check(root.status >= 300 && root.status < 400 && (root.headers.get("location") ?? "").endsWith("/es"), "/ sends a Spanish browser to /es", `HTTP ${root.status}`);
  const dash = await get("/en/app");
  check(dash.status === 200, "dashboard page", `HTTP ${dash.status}`);
  const robots = await get("/robots.txt");
  check(robots.status === 200 && /sitemap/i.test(robots.body), "robots.txt");
  const map = await get("/sitemap.xml");
  const urls = (map.body.match(/<loc>/g) ?? []).length;
  check(map.status === 200 && urls >= 30, "sitemap.xml", `${urls} urls`);
  for (const [path, words] of [
    ["/en/how", ["Can you buy it?", "What can the issuer do?", "estimated close", "fee"]],
    ["/es/how", ["¿Se puede comprar?", "¿Qué puede hacer el emisor?", "cierre estimado", "comisión"]],
    ["/en/contact", ["contact@perkos.xyz", "PerkOS LLC"]],
    ["/es/contact", ["contact@perkos.xyz", "PerkOS LLC"]],
    ["/en/terms", ["Not financial advice", "US persons", "PerkOS LLC"]],
    ["/es/terms", ["No es asesoría financiera", "personas de EE. UU.", "PerkOS LLC"]],
    ["/en/developers", ["/api/v1/check", "/api/v1/tokens", "/api/v1/wallet/", "/api/v1/usage", "$49", "$149", "contact@perkos.xyz"]],
    ["/es/developers", ["/api/v1/check", "Planes", "$49", "$149", "llamadas al mes", "contact@perkos.xyz"]],
  ]) {
    const r = await get(path);
    const text = unescape(r.body);
    const missing = words.filter((w) => !text.includes(w));
    const leftover = /\{fee\}|\{(trial|starter|pro)\.\w+\}|\{stocks\}|\{tokens\}/.test(text);
    check(r.status === 200 && !missing.length && !leftover, path, missing.length ? `missing: ${missing.join(", ")}` : leftover ? "a placeholder was left unfilled" : `HTTP ${r.status}`);
  }
  check(["/en/how", "/en/contact", "/en/terms", "/en/developers"].every((h) => en.body.includes(`href="${h}"`)), "the landing links to How it works, Contact, Terms and the API");
  // In production, Vercel's firewall lets only a person's browser press Continue, and nothing else meets that check.
  const pass = await get("/api/pass?to=/en", { headers: { "sec-fetch-site": "cross-site" } });
  check([403, 429].includes(pass.status) && !pass.headers.get("set-cookie")?.includes("tadashi_pass"), "a program gets no pass", `HTTP ${pass.status}`);
  if (BASE.startsWith("https:")) check(pass.headers.get("x-vercel-mitigated") === "challenge" && !en.headers.get("x-vercel-mitigated"), "Vercel checks who presses Continue, and only that");
  check(en.headers.get("x-frame-options") === "DENY" && en.headers.get("content-security-policy")?.includes("frame-ancestors 'none'"), "no other site can put Tadashi inside its own page");
  const unknown = await get("/en/s/ZZZZ");
  check(unknown.status === 404, "an unknown stock answers 404", `HTTP ${unknown.status}`);
});

await section("The check (live quotes; three stocks, one at a time)", async () => {
  const VERDICT = /You can buy[^<]{5,160}normal wallet|We couldn&#x27;t get a quote|We couldn't get a quote|no [^<]{2,40} token can be bought/;
  for (const [ticker, amount] of [["NVDA", 500], ["TSLA", 50], ["SPY", 5000]]) {
    const r = await get(`/en/s/${ticker}?amount=${amount}`);
    const text = r.body;
    const m = text.match(VERDICT);
    const facts = ["Can you buy it?", "What can the issuer do?"].every((q) => text.includes(q));
    if (r.status !== 200 || !m) fail(`${ticker} at $${amount}`, `HTTP ${r.status}, no answer found`);
    else if (/get a quote/.test(m[0])) warn(`${ticker} at $${amount}`, "Jupiter didn't answer: shown as 'couldn't get a quote'");
    else check(facts, `${ticker} at $${amount}`, unescape(m[0]).slice(0, 90));
    check(!/can&#x27;t be bought[^<]*Jupiter didn/.test(text), `${ticker}: a missing quote is not called "can't be bought"`);
    await sleep(2500);
  }
  const es = await get("/es/s/NVDA?amount=500");
  check(es.status === 200 && /Puedes comprar|No pudimos cotizar/.test(es.body) && es.body.includes("¿Se puede comprar?"), "NVDA in Spanish");
  check(es.body.includes("Copiar para WhatsApp"), "the chat-share button is there");
  check(es.body.includes("amounts=1"), "the three-amount table loads on demand, not on every visit");
});

await section("Share cards", async () => {
  for (const path of ["/en/opengraph-image", "/en/s/NVDA/opengraph-image", "/es/s/TSLA/opengraph-image", `/en/r/${SAMPLE_RECEIPT}/opengraph-image`]) {
    const r = await get(path);
    check(r.status === 200 && r.type.startsWith("image/png") && r.body.length > 20_000, path, `${Math.round(r.body.length / 1024)} KB`);
  }
  const page = await get("/en/s/NVDA");
  check(/property="og:image"/.test(page.body) && /twitter:card" content="summary_large_image"/.test(page.body), "the stock page declares its card");
});

await section("APIs", async () => {
  const h = await json("/api/health");
  const bad = Object.entries(h.data?.checks ?? {}).filter(([, c]) => c.level !== "ok").map(([n, c]) => `${n}: ${c.code}`);
  check(h.status === 200 && h.data?.status === "ok", "health is ok", bad.join(", "));
  const real = await json("/api/token-check?mint=Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh");
  check(real.status === 200 && real.data?.state === "covered" && real.data?.ticker === "NVDA", "token check recognises NVDAx", real.data?.state);
  const usdc = await json("/api/token-check?mint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
  check(usdc.status === 200 && usdc.data?.state === "not-listed", "token check: USDC is not on the list", usdc.data?.state);
  const sell = await json("/api/sell-quote?mint=Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh&amount=0.1");
  check(sell.status === 200 && ["ok", "no-route", "paused"].includes(sell.data?.state), "sell quote for 0.1 NVDAx", sell.data?.state === "ok" ? `$${sell.data.usdc.toFixed(2)}` : sell.data?.state);
  const sellNoCountry = await json("/api/sell", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", amount: 0.1, wallet: "CsVdJ8WH8Q9eHSTRpwtwN3TYApm24QnLKYUMNxJ3DaED" }) });
  check(sellNoCountry.status === 403 || sellNoCountry.status === 400, "sell refuses a request without a country or a declaration", `HTTP ${sellNoCountry.status} ${sellNoCountry.data?.error ?? ""}`);
  const week = await json("/api/weekly?lang=es&tickers=TSLA");
  check(week.status === 200 && (week.data?.lines ?? []).length >= 2 && week.data.lines.length <= 5, "weekly summary for a followed stock", week.data?.lines?.[1]);
  const tg = await get("/api/telegram/webhook", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  check(tg.status === 403, "the Telegram webhook refuses calls without Telegram's secret", `HTTP ${tg.status}`);
  const alerts = await json("/api/alerts");
  ok("Telegram alerts", alerts.data?.telegram ? "on" : "off (no bot yet)");
  const tokens = await json("/api/tokens");
  const rows = tokens.data?.rows ?? [];
  check(rows.length === 36, "all 36 tokens are listed", `${rows.length}`);
  check(TICKERS.every((t) => rows.some((r) => r.ticker === t)), "all 10 stocks are covered");
  check(rows.every((r) => r.powers && typeof r.powers.freeze === "boolean"), "every token's rules were read from Solana");
  const approved = rows.filter((r) => r.access !== "open").length;
  ok("tokens a normal wallet can't hold", `${approved} of ${rows.length}`);
  const stock = await json("/api/stock/nvidia");
  check(stock.data?.reference?.priceUsd > 0 && stock.data?.solanaVersions?.length >= 3, "the stock API returns tokens and the estimated close", `close $${stock.data?.reference?.priceUsd?.toFixed(2)}`);
  const market = await json("/api/market");
  check(market.data?.rows?.length === 10 && ["open", "closed"].includes(market.data?.market?.status), "the market board", market.data?.market?.status);
  for (const [path, status, to] of [["/api/market", 307, "/api/v1/tokens"], ["/api/tokens", 307, "/api/v1/tokens"], ["/api/stock/nvidia", 307, "/api/v1/check"], ["/api/series?ticker=NVDA&range=1d", 403, ""], ["/api/flow", 403, ""]]) {
    const r = await fetch(BASE + path, { redirect: "manual", headers: { "user-agent": "node" } });
    check(r.status === status && (r.headers.get("location") ?? "").includes(to), `${path} sends a program to the API`, `HTTP ${r.status} ${r.headers.get("location") ?? ""}`);
  }
  const terms = await fetch(`${BASE}/api/v1/check?ticker=NVDA&amount=500`);
  const offer = terms.headers.get("payment-required") ? JSON.parse(Buffer.from(terms.headers.get("payment-required"), "base64").toString()) : null;
  check(terms.status === 402 && offer?.extensions?.bazaar?.info?.input?.type === "http", "the 402 describes the call for the x402 catalogs");
  const hold = await json("/api/holdings?owner=6jZ5cZtcPkCyUea1A9dgtKSLxKTi9rokpEweaufYzADW");
  check(hold.status === 200 && Array.isArray(hold.data?.holdings), "holdings of a public address", `HTTP ${hold.status} ${hold.status === 200 ? "" : String(hold.body).slice(0, 120)}`);
  // A public wallet that held stock tokens on 14 Dec 2026. If it sold them, this is a warning, not a failure.
  const held = await json("/api/holdings?owner=CsVdJ8WH8Q9eHSTRpwtwN3TYApm24QnLKYUMNxJ3DaED");
  const hs = held.data?.holdings ?? [];
  if (held.status !== 200) fail("a wallet with stock tokens", `HTTP ${held.status}`);
  else if (!hs.length) warn("a wallet with stock tokens", "the sample wallet holds none now; pick another one");
  else {
    ok("a wallet with stock tokens", `${hs.length} tokens, $${Math.round(held.data.totalUsd)}`);
    check(hs.every((h) => h.valueUsd > 0 && h.amount > 0), "every holding has an amount and a value");
    check(hs.some((h) => h.powers && typeof h.powers.move === "boolean"), "holdings say what the issuer can do", `${hs.filter((h) => h.powers).length} of ${hs.length} read`);
  }
  const badAddr = await json("/api/holdings?owner=not-an-address");
  check(badAddr.status === 400, "holdings rejects a bad address", `HTTP ${badAddr.status}`);
  const buy = await json("/api/buy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ticker: "NVDA", amount: 500 }) });
  check(buy.status === 403 || buy.status === 400, "buy refuses a request without a country or a declaration", `HTTP ${buy.status} ${buy.data?.error ?? ""}`);
  const cron = await get("/api/cron/close-snapshot");
  check(cron.status === 401 || cron.status === 403, "the cron route needs its secret", `HTTP ${cron.status}`);
  const stats = await get("/api/stats");
  check(stats.status === 401 || stats.status === 403, "stats need a key", `HTTP ${stats.status}`);
});

async function verifyReceipt(id, label) {
  const page = await get(`/en/r/${id}`);
  if (page.status !== 200) return fail(`${label}: receipt page`, `HTTP ${page.status}`);
  const html = page.body;
  ok(`${label}: receipt page`, `/en/r/${id}`);
  check(/You can buy|We couldn&#x27;t get a quote|No .* token/.test(html), `${label}: opens with the answer`);
  // 1. The text shown hashes to the fingerprint.
  const start = html.indexOf("{&quot;");
  const end = start < 0 ? -1 : html.indexOf("</", start);
  const text = start < 0 ? "" : unescape(html.slice(start, end));
  const root = (html.match(new RegExp(`${id}[0-9a-f]{52}`)) ?? [])[0];
  if (!text || !root) return fail(`${label}: could not read the hashed text or the fingerprint from the page`);
  check(sha256(text) === root, `${label}: the text shown hashes to the fingerprint`, root.slice(0, 16) + "…");
  let body = null;
  try { body = JSON.parse(text); } catch { /* reported below */ }
  check(body?.kind === "tadashi.check" && body?.ticker && Array.isArray(body?.versions), `${label}: the body is a check`, `${body?.ticker} $${body?.amountUsd}`);
  // 2. The same fingerprint is in a Memo transaction on Solana, read from a public node (not from Tadashi).
  const sig = (html.match(/solscan\.io\/tx\/([1-9A-HJ-NP-Za-km-z]{60,90})/) ?? [])[1];
  if (!sig) return warn(`${label}: not anchored yet`);
  const devnet = /cluster=devnet/.test(html);
  // Asked the way the Verify button asks: with the site as Origin, on the same nodes and in the same order
  // (lib/anchor-verify.ts). Some public nodes refuse browser requests, so at least one of them must answer.
  const nodes = devnet ? ["https://api.devnet.solana.com"] : ["https://solana-rpc.publicnode.com", "https://api.mainnet-beta.solana.com"];
  const refused = [];
  for (const node of nodes) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(node, { method: "POST", headers: { "content-type": "application/json", origin: "https://www.tadashi.app" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }] }) }).catch(() => null);
      const tx = res?.ok ? (await res.json().catch(() => null))?.result : null;
      if (tx) {
        const memos = (tx.transaction?.message?.instructions ?? []).filter((i) => i.program === "spl-memo").map((i) => String(i.parsed));
        check(tx.meta?.err === null && memos.includes(`tadashi:${root}`), `${label}: the fingerprint is on Solana ${devnet ? "devnet" : "mainnet"}, read as a browser would`, `${new URL(node).host} · ${sig.slice(0, 12)}…`);
        if (refused.length) ok(`${label}: nodes that refused a browser request`, refused.join(", "));
        return;
      }
      if (res && !res.ok) { refused.push(`${new URL(node).host} (HTTP ${res.status})`); break; }
      await sleep(3000);
    }
  }
  // Free public nodes keep only recent history, so an older receipt isn't there. The Verify button then asks
  // Tadashi's server (/api/anchor), which reads full history, and says so: that is what is checked here.
  const viaServer = await json(`/api/anchor?sig=${encodeURIComponent(sig)}&network=${devnet ? "devnet" : "mainnet"}`);
  const memos = (viaServer.data?.tx?.transaction?.message?.instructions ?? []).filter((i) => i.program === "spl-memo").map((i) => String(i.parsed));
  if (viaServer.status === 200 && viaServer.data?.tx?.meta?.err === null && memos.includes(`tadashi:${root}`)) {
    ok(`${label}: the fingerprint is on Solana, read by Tadashi's server (no public node gave it to a browser)`, refused.join(", ") || "public nodes don't keep it anymore");
    return;
  }
  fail(`${label}: neither a public Solana node nor Tadashi's server returned the transaction`, refused.join(", "));
}

await section("The paid API (/api/v1)", async () => {
  const spec = await json("/api/v1/openapi.json");
  const paths = Object.keys(spec.data?.paths ?? {});
  check(spec.status === 200 && paths.length === 10 && paths.includes("/api/v1/check"), "openapi.json", `${paths.length} routes`);
  for (const path of ["/api/v1/check?ticker=NVDA&amount=500", "/api/v1/tokens", "/api/v1/tokens/Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", "/api/v1/wallet/CsVdJ8WH8Q9eHSTRpwtwN3TYApm24QnLKYUMNxJ3DaED", "/api/v1/usage", "/api/v1/changes", "/api/v1/webhook", "/api/v1/billing"]) {
    const r = await json(path);
    // Reading calls can be paid for one by one (x402): without a key or a payment they say the price, and give no data.
    const payable = /\/v1\/(check|tokens|wallet|changes)/.test(path);
    const terms = r.data?.accepts?.[0];
    if (payable) check(r.status === 402 && terms?.network === "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp" && Boolean(terms.payTo) && !r.data.tokens, `asks for a key or a payment: ${path.split("?")[0]}`, `HTTP ${r.status}, $${Number(terms?.amount) / 1e6}`);
    else check(r.status === 401 && r.data?.error?.code === "unauthorized", `closed without a key: ${path.split("?")[0]}`, `HTTP ${r.status}`);
  }
  const pay = await json("/api/v1/billing/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan: "pro" }) });
  check(pay.status === 401, "nobody can confirm a payment without a key", `HTTP ${pay.status}`);
  const bad = await json("/api/v1/check?ticker=NVDA", { headers: { authorization: `Bearer tds_${"0".repeat(40)}` } });
  check(bad.status === 401, "a key nobody was given is refused", `HTTP ${bad.status}`);
  // With a key (TADASHI_API_KEY in the environment) the real answers are checked too. Each call counts against that key.
  const key = process.env.TADASHI_API_KEY;
  if (!key) return ok("with a key", "skipped: set TADASHI_API_KEY to test real answers");
  const auth = { headers: { authorization: `Bearer ${key}` } };
  const c = await json("/api/v1/check?ticker=NVDA&amount=500", auth);
  const tokens = c.data?.tokens ?? [];
  if (c.status !== 200) fail("a check with a key", `HTTP ${c.status} ${c.data?.error?.code ?? ""}`);
  else {
    ok("a check with a key", `${tokens.filter((t) => t.canBuy).length} of ${tokens.length} can be bought · plan ${c.headers.get("x-tadashi-plan")}, ${c.headers.get("x-quota-remaining")} calls left this month`);
    check(tokens.length >= 3 && tokens.every((t) => typeof t.canBuy === "boolean" && (t.canBuy ? t.quote?.costPerShareUsd > 0 && t.reason === null : t.quote === null && typeof t.reason === "string")), "every token says whether it can be bought, with a quote or a reason");
    check(tokens.every((t) => t.issuerCan === null || ["freeze", "pause", "moveOutOfWallet"].every((k) => typeof t.issuerCan[k] === "boolean")), "issuer powers are true, false, or null when unread");
    check(typeof c.data.answer?.verdict === "string" && c.data.answer.verdict.length > 20 && !/\bbest\b|recommend/i.test(JSON.stringify(c.data.answer)), "the answer in words", c.data.answer?.verdict?.slice(0, 70));
    if (c.data.estimatedClose) check(c.data.estimatedClose.source === "tadashi" && c.data.estimatedClose.priceUsd > 0, "the estimated close is Tadashi's own sample", `$${c.data.estimatedClose.priceUsd.toFixed(2)} from ${c.data.estimatedClose.sampleSize} tokens`);
    else warn("the estimated close", "no sample for the last close: the gap is not reported");
    check(!/coingecko/i.test(JSON.stringify(c.data)), "no CoinGecko data in the answer");
  }
  const list = await json("/api/v1/tokens", auth);
  check(list.status === 200 && list.data?.count >= 30 && list.data.tokens.some((t) => t.access === "issuer-approval"), "the token list with its rules", `${list.data?.count} tokens, ${list.data?.unread} unread`);
  const bill = await json("/api/v1/billing", auth);
  if (bill.status !== 200) fail("how to pay", `HTTP ${bill.status}`);
  else if (!bill.data.pay?.on) warn("how to pay", "paying from the API is switched off (TADASHI_TREASURY_WALLET is not an address)");
  else {
    const p = bill.data.pay;
    const links = (p.plans ?? []).every((x) => x.solanaPay.startsWith(`solana:${p.recipient}?amount=${x.priceUsd}&spl-token=${p.mint}&reference=${p.reference}`));
    check(p.mint === "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" && p.plans?.length === 2 && links, "how to pay: USDC to the treasury, with this key's reference", `${p.recipient.slice(0, 4)}…${p.recipient.slice(-4)}`);
  }
  const usage = await json("/api/v1/usage", auth);
  check(usage.status === 200 && usage.data?.month?.used >= 2 && usage.data.plan?.callsPerMonth > 0, "usage counts the calls just made", `${usage.data?.month?.used} this month`);
});

await section("A receipt, end to end", async () => {
  await verifyReceipt(SAMPLE_RECEIPT, "sample");
  // The Verify button's fallback: Tadashi's server reads the same transaction when no public node answers a browser.
  const page = await get(`/en/r/${SAMPLE_RECEIPT}`);
  const sig = (page.body.match(/solscan\.io\/tx\/([1-9A-HJ-NP-Za-km-z]{60,90})/) ?? [])[1];
  const viaServer = await json(`/api/anchor?sig=${sig}&network=mainnet`);
  const memos = (viaServer.data?.tx?.transaction?.message?.instructions ?? []).map((i) => String(i.parsed));
  check(viaServer.status === 200 && memos.some((m) => m.startsWith(`tadashi:${SAMPLE_RECEIPT}`)), "the server fallback returns the same memo", `HTTP ${viaServer.status}`);
  const badSig = await get("/api/anchor?sig=nope&network=mainnet");
  check(badSig.status === 400, "the fallback rejects a bad signature", `HTTP ${badSig.status}`);
  const missing = await get("/en/r/000000000000");
  check(/No receipt with that id/.test(missing.body), "an unknown receipt id says so");
  if (MAKE_RECEIPT) {
    const made = await json("/api/receipts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ticker: "TSLA", amount: 50 }) });
    if (made.status !== 200 || !made.data?.id) return fail("create a receipt", `HTTP ${made.status}`);
    ok("create a receipt", made.data.id);
    await sleep(6000);
    await verifyReceipt(made.data.id, "new");
  }
  const badReq = await json("/api/receipts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ticker: "ZZZZ", amount: 500 }) });
  check(badReq.status >= 400 && badReq.status < 500, "receipts reject an unknown stock", `HTTP ${badReq.status}`);
});

console.log(`\n${failed ? "FAILED" : "PASSED"}: ${failed} failed, ${warned} warnings`);
process.exit(failed ? 1 : 0);
