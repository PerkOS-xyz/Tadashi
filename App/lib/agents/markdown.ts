import "server-only";
// The pages in Markdown, for agents that ask with "Accept: text/markdown" (proxy.ts rewrites them to /api/md).
// The same facts as the HTML: the home, each stock's check (the API's own words, no CoinGecko data), and the docs.
import { getApiCheck, renderCheck } from "@/lib/api/check";
import { DESCRIPTION, MCP_PATH, ORIGIN } from "@/lib/agents/discovery";
import { docHref, getDoc, isDocSlug, type Doc } from "@/lib/content/docs";
import { tadashiFee } from "@/lib/fees";
import { dict, feePct, isLang, type Lang } from "@/lib/i18n";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

const abs = (lang: Lang, href: string) => { const h = docHref(lang, href); return h.startsWith("/") ? `${ORIGIN}${h}` : h; };

function front(title: string, url: string) {
  return `---\ntitle: ${JSON.stringify(title)}\nurl: ${url}\nagent:\n  mcp: ${ORIGIN}${MCP_PATH}\n  api: ${ORIGIN}/api/v1/openapi.json\n  skill: ${ORIGIN}/.well-known/agent-skills/tadashi-check/SKILL.md\n  auth: ${ORIGIN}/auth.md\n---\n\n`;
}

function home(lang: Lang) {
  const t = dict(lang);
  const rows = SOLANA_STOCKS.map((s) => `- [${s.ticker} · ${s.name}](${ORIGIN}/${lang}/s/${s.ticker}) — ${s.versions.map((v) => `${v.symbol} (${v.issuer})`).join(", ")}`);
  return front("Tadashi · Stock Tokens", `${ORIGIN}/${lang}`) +
    `# ${t.heroTitle}\n\n${t.metaDescription}\n\n## For agents\n\n${DESCRIPTION}\n\n- MCP server: ${ORIGIN}${MCP_PATH}\n- REST API: ${ORIGIN}/api/v1/openapi.json ([docs](${ORIGIN}/${lang}/developers))\n- Skill: ${ORIGIN}/.well-known/agent-skills/tadashi-check/SKILL.md\n\n## Stocks covered\n\n${rows.join("\n")}\n\n` +
    `Each stock page answers for an amount: ${ORIGIN}/${lang}/s/NVDA?amount=500\n`;
}

function doc(lang: Lang, d: Doc, url: string) {
  const out: string[] = [front(d.metaTitle, url), `# ${d.title}\n`, d.lead, ""];
  for (const s of d.sections) {
    out.push(`## ${s.title}\n`);
    for (const p of s.body ?? []) out.push(p, "");
    for (const i of s.items ?? []) out.push(`- **${i.term}**: ${i.body}${i.link ? ` ([${i.link.label}](${abs(lang, i.link.href)}))` : ""}`);
    if (s.items?.length) out.push("");
    for (const l of s.list ?? []) out.push(`- ${l}`);
    if (s.list?.length) out.push("");
    if (s.quote) out.push(`> ${s.quote}`, "");
    if (s.code) out.push("```", s.code, "```", "");
    if (s.note) out.push(`_${s.note}_`, "");
    if (s.link) out.push(`[${s.link.label}](${abs(lang, s.link.href)})`, "");
  }
  return out.join("\n");
}

async function stock(lang: Lang, ticker: string, amount: number) {
  const url = `${ORIGIN}/${lang}/s/${ticker}?amount=${amount}`;
  // Read by programs: the saved copy, with its own small ration of new quotes. The paid API's is for who pays for it.
  const data = await getApiCheck(ticker, amount, new Date(), "saved").catch(() => null);
  const found = data && { data, cached: true };
  const s = SOLANA_STOCKS.find((x) => x.ticker === ticker)!;
  if (!found) return front(`${s.name} (${ticker})`, url) + `# ${s.name} (${ticker}) on Solana\n\nThe check couldn't be read right now. Try again in a moment.\n`;
  const r = renderCheck(found.data, lang, found.cached);
  const tokenRows = found.data.tokens.map((tk) =>
    `| ${tk.symbol} | ${tk.issuer} | ${tk.canBuy ? "yes" : `no (${tk.reason ?? "—"})`} | ${tk.issuerCan ? Object.entries(tk.issuerCan).filter(([, v]) => v).map(([k]) => k).join(", ") || "none" : "unread"} | ${tk.quote?.costPerShareUsd != null ? `$${tk.quote.costPerShareUsd.toFixed(2)}` : "—"} | \`${tk.mint}\` |`);
  return front(`${s.name} (${ticker}) on Solana`, url) +
    `# ${s.name} (${ticker}) on Solana — $${amount}\n\nRead at ${found.data.asOf}.\n\n**${r.answer.verdict}**\n\n1. ${r.answer.canBuy}\n2. ${r.answer.issuerCan}\n3. ${r.answer.price ?? ""}\n\n` +
    `| Token | Issuer | Normal wallet can buy | Issuer can | All-in per share | Mint |\n|---|---|---|---|---|---|\n${tokenRows.join("\n")}\n\n${r.disclaimer}\n`;
}

/** Markdown for a page path, or null if there's no Markdown version of it. */
export async function pageMarkdown(path: string, search: URLSearchParams): Promise<string | null> {
  const m = /^\/([a-z]{2})(?:\/(.*))?$/.exec(path.replace(/\/$/, "") || "/");
  if (!m || !isLang(m[1])) return null;
  const lang = m[1];
  const rest = m[2] ?? "";
  if (!rest) return home(lang);
  const st = /^s\/([A-Za-z.]+)$/.exec(rest);
  if (st) {
    const ticker = st[1].toUpperCase();
    if (!SOLANA_STOCKS.some((s) => s.ticker === ticker)) return null;
    const amount = Math.min(100_000, Math.max(1, Math.round(Number(search.get("amount")) || 500)));
    return stock(lang, ticker, amount);
  }
  if (isDocSlug(rest)) return doc(lang, getDoc(rest, lang, feePct(tadashiFee()?.bps ?? 50)), `${ORIGIN}/${lang}/${rest}`);
  return null;
}
