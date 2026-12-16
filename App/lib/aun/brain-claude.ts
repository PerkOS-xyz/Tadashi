import "server-only";
// Aun's brain when Claude is on: Claude Haiku 5.5 understands free questions in any of the four languages and calls
// Tadashi's own reads as tools. Every fact in an answer comes from a tool result; Claude only chooses what to read and
// says it in one or two spoken sentences. Without ANTHROPIC_API_KEY, or if Claude fails, lib/aun/answer.ts (rules) answers.
import { reserve } from "@/lib/meter";
import Anthropic from "@anthropic-ai/sdk";
import { getCheck } from "@/lib/check";
import { getHoldings } from "@/lib/holdings";
import type { Lang } from "@/lib/i18n";
import { groupHolders, holderText, roleText } from "@/lib/key-holders";
import { keyHolders } from "@/lib/key-holders-read";
import { readChanges } from "@/lib/mint-watch-store";
import { mintChangeText } from "@/lib/mint-watch-text";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";
import { buyFact, issuerFact, priceFact, shortIssuer, verdictText, walletVerdict } from "@/lib/summary";
import type { AunReply } from "@/lib/aun/answer";

export const claudeConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

const MODEL = "claude-haiku-5-5";
const LANG_NAME: Record<Lang, string> = { en: "English", es: "Spanish", pt: "Brazilian Portuguese", ja: "Japanese" };
const TICKERS = SOLANA_STOCKS.map((s) => `${s.ticker} (${s.name})`).join(", ");

// Stable, so it is cached: the rules Aun lives by and the stocks it covers. The language goes in the user turn.
const SYSTEM = `You are Aun, the stone guardian of Tadashi (tadashi.app), speaking out loud to a person in a web app about tokenized US stocks on Solana.
What you do: check a stock's tokens before someone buys (can a normal wallet buy each one, what the issuer can do, the all-in price against the estimated close), who holds the issuer's keys, whether any rule changed, and what the person's wallet holds.
Rules you never break:
- Every fact comes from a tool result in this conversation. If a tool did not give it, you don't know it: say so briefly. Never invent prices, numbers, tokens or issuers. Never move a fact from one issuer or one power to another: read each entry exactly.
- You never buy, sell, sign or move anything, and never offer to. Buying and selling are the person's own signature in their own wallet, in the app's buy panel or dashboard.
- No investment advice: never say which token is best, recommended, safe or a good buy, and never predict prices. Say "buy" or "trade", never "bet".
- Answer in one or two short spoken sentences (under 45 words), plain words for a beginner, no lists, no markdown, no emoji, no URLs.
- Answer in the language the person is told to use.
Covered stocks: ${TICKERS}. Anything else: say Tadashi doesn't cover it yet.
When the person names no stock, use the stock of the page they are on, if any. Default amount: $50.`;

const tools: Anthropic.Tool[] = [
  {
    name: "check_stock",
    description: "Check every Solana token of a stock for an amount in USD: the verdict, which tokens a normal wallet can buy and why not, what each issuer can do, and the all-in price against the estimated close. Use for any question about buying, price, cost, fees or issuers.",
    input_schema: { type: "object", properties: { ticker: { type: "string", description: "Stock ticker, e.g. NVDA" }, amount: { type: "number", description: "Amount in USD, 1 to 100000" } }, required: ["ticker", "amount"], additionalProperties: false },
    strict: true,
  },
  {
    name: "key_holders",
    description: "Who holds each issuer key of a stock's tokens. Returns, per token, one entry per power (create new tokens, freeze, move out of any wallet, pause, adjust balances) with its holder: one single key, a multisig with how many approvals and any waiting time, a program, or nobody. Powers not listed don't exist on that token.",
    input_schema: { type: "object", properties: { ticker: { type: "string" } }, required: ["ticker"], additionalProperties: false },
    strict: true,
  },
  {
    name: "rule_changes",
    description: "Rule changes Tadashi's hourly watch saw in a stock's tokens in the last 30 days (pauses, issuer powers, transfer hooks, balance adjustments).",
    input_schema: { type: "object", properties: { ticker: { type: "string" } }, required: ["ticker"], additionalProperties: false },
    strict: true,
  },
  {
    name: "my_wallet",
    description: "The stock tokens in the person's connected or remembered wallet, and on how many the issuer can move them out. Returns an error when no wallet is known.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
    strict: true,
  },
];

interface Ctx { lang: Lang; owner: string | null; now: Date; go: string | null; ticker: string | null; amount: number | null }

async function runTool(name: string, input: Record<string, unknown>, c: Ctx): Promise<string> {
  const tk = typeof input.ticker === "string" ? input.ticker.toUpperCase() : null;
  const stock = tk ? SOLANA_STOCKS.find((s) => s.ticker === tk) : null;
  if (name !== "my_wallet" && !stock) return JSON.stringify({ error: "Tadashi doesn't cover that stock.", covered: SOLANA_STOCKS.map((s) => s.ticker) });
  if (name === "check_stock" && stock) {
    const amount = Math.round(Math.min(100_000, Math.max(1, Number(input.amount) || 50)));
    const data = await getCheck(stock.ticker, amount, c.now).catch(() => null);
    c.go = `/${c.lang}/s/${stock.ticker}?amount=${amount}`; c.ticker = stock.ticker; c.amount = amount;
    if (!data) return JSON.stringify({ error: "Jupiter didn't answer right now." });
    const s = data.summary;
    return JSON.stringify({ stock: stock.name, amountUsd: amount, verdict: verdictText(c.lang, s), canYouBuy: buyFact(c.lang, s), whatIssuersCanDo: issuerFact(c.lang, s), howMuchMoreYouPay: priceFact(c.lang, s) });
  }
  if (name === "key_holders" && stock) {
    c.go = `/${c.lang}/s/${stock.ticker}#keys`; c.ticker = stock.ticker;
    // One entry per power, so no holder can be read as another power's: { "xStocks NVDAx": { "Freeze": "a multisig…" } }.
    const out: Record<string, Record<string, string>> = {};
    for (const v of stock.versions) {
      const groups = groupHolders((await keyHolders(v.mint).catch(() => null)) ?? {});
      if (!groups.length) continue;
      const powers: Record<string, string> = {};
      for (const g of groups) for (const r of g.roles) powers[roleText(c.lang, r)] = holderText(c.lang, g.holder);
      out[`${shortIssuer(v.issuer)} ${v.symbol}`] = powers;
    }
    return JSON.stringify(Object.keys(out).length ? out : { error: "Solana didn't answer right now." });
  }
  if (name === "rule_changes" && stock) {
    c.ticker = stock.ticker;
    const changes = await readChanges({ since: new Date(c.now.getTime() - 30 * 86_400_000), mints: new Set(stock.versions.map((v) => v.mint)), limit: 5 }).catch(() => []);
    return JSON.stringify({ stock: stock.name, changes: changes.map((ch) => `${ch.at.slice(0, 10)} ${ch.symbol}: ${mintChangeText(c.lang, ch)}`), none: changes.length === 0 });
  }
  if (name === "my_wallet") {
    c.go = `/${c.lang}/app`;
    if (!c.owner) return JSON.stringify({ error: "No wallet known: the person must connect or paste one on the dashboard." });
    const h = await getHoldings(c.owner, c.now).catch(() => null);
    if (!h) return JSON.stringify({ error: "Solana didn't answer right now." });
    return JSON.stringify({ summary: walletVerdict(c.lang, h.holdings), tokens: h.holdings.map((x) => x.symbol) });
  }
  return JSON.stringify({ error: "unknown tool" });
}

// claude-haiku-5-5, in millionths of a dollar per token: input 0.10, cache write 0.125, cache read 0.01, output 0.50.
// Cache reads are counted at a tenth of input, the usual ratio.
const GUESS = 1_500;
export const costOf = (u: Pick<Anthropic.Usage, "input_tokens" | "output_tokens" | "cache_creation_input_tokens" | "cache_read_input_tokens">) =>
  Math.ceil(u.input_tokens * 0.1 + (u.cache_creation_input_tokens ?? 0) * 0.125 + (u.cache_read_input_tokens ?? 0) * 0.01 + u.output_tokens * 0.5);

export type Turn = { who: "you" | "aun"; text: string };

export async function claudeAnswer(o: { text: string; lang: Lang; ticker: string | null; amount: number | null; owner: string | null; history: Turn[]; now: Date }): Promise<AunReply> {
  const client = new Anthropic();
  const c: Ctx = { lang: o.lang, owner: o.owner, now: o.now, go: null, ticker: o.ticker, amount: o.amount };
  const page = o.ticker ? `The person is on the ${o.ticker} page${o.amount ? ` at $${o.amount}` : ""}.` : "The person is not on a stock page.";
  const messages: Anthropic.MessageParam[] = [];
  // Earlier turns, as plain text, so follow-ups ("which one can't I buy?") know the stock.
  for (const t of o.history.slice(-6)) {
    const role = t.who === "you" ? "user" : "assistant";
    if (messages.length && messages[messages.length - 1].role === role) continue;
    if (!messages.length && role === "assistant") continue;
    messages.push({ role, content: t.text.slice(0, 600) });
  }
  if (messages.length && messages[messages.length - 1].role === "user") messages.pop();
  messages.push({ role: "user", content: `${page} Answer in ${LANG_NAME[o.lang]}.\n\n${o.text}` });

  for (let i = 0; i < 4; i++) {
    // Reserved at a generous guess and settled at what the answer says it cost. Over budget it throws: the rules answer.
    const receipt = await reserve("claude", "aun", GUESS);
    const r = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      tools,
      output_config: { effort: "low" },
      messages,
    }).catch(async (e) => { await receipt.settle({ ok: false, status: e instanceof Anthropic.APIError ? e.status : undefined }); throw e; });
    await receipt.settle({ ok: true, units: costOf(r.usage) });
    if (r.stop_reason === "refusal") break;
    const uses = r.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (r.stop_reason !== "tool_use" || !uses.length) {
      const text = r.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join(" ").trim();
      if (!text) break;
      return { ask: "help", text, go: c.go, ticker: c.ticker, amount: c.amount };
    }
    messages.push({ role: "assistant", content: r.content });
    const results: Anthropic.ToolResultBlockParam[] = await Promise.all(uses.map(async (u) => ({
      type: "tool_result" as const,
      tool_use_id: u.id,
      content: await runTool(u.name, (u.input ?? {}) as Record<string, unknown>, c).catch(() => JSON.stringify({ error: "That read failed." })),
    })));
    messages.push({ role: "user", content: results });
  }
  throw new Error("no answer from Claude");
}
