// What AI agents read to find and use Tadashi: the API catalog (RFC 9727), the MCP server card, the Agent Skills
// index with its SKILL.md, and the agentic resource catalog (ARD). All built from the same facts, served under
// /.well-known/ (app/api/well-known). No secrets, nothing per user.
import { createHash } from "node:crypto";
import { PLANS } from "@/lib/api/plans";
import { FREE_PAGES } from "@/lib/free-pages";
import { PRICE_USD } from "@/lib/x402/price";
import { SOLANA_STOCKS } from "@/lib/registry/solana-versions";

export const ORIGIN = "https://www.tadashi.app";
export const MCP_PATH = "/api/mcp";
export const MCP_PROTOCOL = "2025-06-18";
export const SERVER_VERSION = "1.0.0";
const tickers = SOLANA_STOCKS.map((s) => s.ticker).join(", ");
const tokens = SOLANA_STOCKS.reduce((n, s) => n + s.versions.length, 0);

export const DESCRIPTION =
  `Tadashi checks tokenized stocks on Solana before you buy: whether a normal wallet can buy each token, what the issuer can do ` +
  `to it (freeze, pause, move it out of a wallet), who holds those keys, and how far the price is from the stock's estimated close. ` +
  `Covers ${SOLANA_STOCKS.length} stocks (${tickers}) and their ${tokens} tokens from xStocks, Ondo, Backpack and Securitize. Facts read on Solana and Jupiter, not investment advice.`;

/** RFC 9727 API catalog (application/linkset+json). */
export function apiCatalog() {
  return {
    linkset: [
      {
        anchor: `${ORIGIN}/api/v1`,
        "service-desc": [{ href: `${ORIGIN}/api/v1/openapi.json`, type: "application/json" }],
        "service-doc": [{ href: `${ORIGIN}/en/developers`, type: "text/html" }],
        status: [{ href: `${ORIGIN}/api/health`, type: "application/json" }],
      },
      {
        anchor: `${ORIGIN}${MCP_PATH}`,
        "service-desc": [{ href: `${ORIGIN}/.well-known/mcp/server-card.json`, type: "application/json" }],
        "service-doc": [{ href: `${ORIGIN}/.well-known/agent-skills/tadashi-check/SKILL.md`, type: "text/markdown" }],
        status: [{ href: `${ORIGIN}/api/health`, type: "application/json" }],
      },
    ],
  };
}

/** The tools the MCP server offers (also listed in the server card). All read-only. */
export const MCP_TOOLS = [
  {
    name: "check_stock",
    title: "Check a stock's tokens on Solana",
    description: "For a stock and an amount in USD: which of its Solana tokens a normal wallet can buy, what each issuer can do to them, the all-in price for that amount and its gap to the estimated close, with the answer in plain words.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: `The stock: one of ${tickers}.` },
        amount: { type: "number", description: "US dollars to put in (default 500).", minimum: 1, maximum: 100000 },
        lang: { type: "string", enum: ["en", "es", "pt", "ja"], description: "Language of the plain-words answer (default en)." },
      },
      required: ["ticker"],
      additionalProperties: false,
    },
  },
  {
    name: "list_tokens",
    title: "List the stock tokens Tadashi covers",
    description: "Every stock token on Solana that Tadashi reads, with its issuer, mint, who can buy it and the issuer's powers. Optionally for one stock.",
    inputSchema: {
      type: "object",
      properties: { ticker: { type: "string", description: "Only this stock's tokens, e.g. NVDA." } },
      additionalProperties: false,
    },
  },
  {
    name: "token_info",
    title: "Read one token's rules",
    description: "One token by its Solana mint address: issuer, stock, whether a normal wallet can hold it, what the issuer can do, who holds those keys (single key, multisig, program) and its balance adjustments.",
    inputSchema: {
      type: "object",
      properties: { mint: { type: "string", description: "The token's Solana mint address." } },
      required: ["mint"],
      additionalProperties: false,
    },
  },
  {
    name: "rule_changes",
    title: "Changes in the issuers' rules",
    description: "What changed in the stock tokens' on-chain rules (freeze, pause, delegate, hook, balance multiplier, key holders) since a date. Read hourly.",
    inputSchema: {
      type: "object",
      properties: { since: { type: "string", description: "ISO date or time, e.g. 2026-12-01. Default: the last 7 days." } },
      additionalProperties: false,
    },
  },
  {
    name: "wallet_tokens",
    title: "Stock tokens in a wallet",
    description: "The stock tokens a Solana wallet holds, with what each issuer can do to them. Read-only: nothing is signed or moved.",
    inputSchema: {
      type: "object",
      properties: { address: { type: "string", description: "A Solana wallet address." } },
      required: ["address"],
      additionalProperties: false,
    },
  },
] as const;

/** MCP Server Card (SEP-1649). */
export function serverCard() {
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/mcp-server-card/v1.json",
    version: "1.0",
    protocolVersion: MCP_PROTOCOL,
    serverInfo: { name: "tadashi", title: "Tadashi · Stock Tokens", version: SERVER_VERSION },
    description: DESCRIPTION,
    iconUrl: `${ORIGIN}/icon.svg`,
    documentationUrl: `${ORIGIN}/en/developers`,
    transport: { type: "streamable-http", endpoint: `${ORIGIN}${MCP_PATH}` },
    capabilities: { tools: { listChanged: false } },
    authentication: {
      required: true,
      schemes: ["bearer"],
      description: `Send a Tadashi API key as 'Authorization: Bearer tds_…' (the same key as the REST API). Plans: Trial free (${PLANS.trial.perMonth} calls a month), Starter $${PLANS.starter.priceUsd} and Pro $${PLANS.pro.priceUsd} a month. Free key at ${ORIGIN}/en/developers#key, or with a wallet signature: ${ORIGIN}/auth.md. Without a key, each tool call can be paid for on its own with x402: $${PRICE_USD} in USDC on Solana.`,
    },
    tools: MCP_TOOLS.map(({ name, title, description }) => ({ name, title, description })),
  };
}

/** The skill an agent reads to use Tadashi. */
export function skillMd() {
  return `---
name: tadashi-check
description: Check a tokenized stock on Solana before buying it with Tadashi (which tokens a normal wallet can buy, what the issuer can do, who holds the keys, price vs the estimated close). Use when someone asks about NVDAx, TSLAx, Ondo or Backpack stock tokens, or wants to know what an issuer can do to a stock token on Solana.
---

# Tadashi: check a stock token on Solana

${DESCRIPTION}

## Two ways to use it
- **MCP** (Streamable HTTP): \`${ORIGIN}${MCP_PATH}\`. Tools: ${MCP_TOOLS.map((t) => `\`${t.name}\``).join(", ")}.
- **REST**: OpenAPI at \`${ORIGIN}/api/v1/openapi.json\`, docs at ${ORIGIN}/en/developers.

Both take a Tadashi API key: \`Authorization: Bearer tds_…\`. An agent with a Solana wallet can get a free one by itself: follow ${ORIGIN}/auth.md. People get theirs at ${ORIGIN}/en/developers#key. Ask the person before using their wallet to sign. Trial is free (${PLANS.trial.perMonth} calls a month); Starter $${PLANS.starter.priceUsd} and Pro $${PLANS.pro.priceUsd} a month. Without a key, a client that speaks x402 can pay for each call: $${PRICE_USD} in USDC on Solana (the terms come in the 402 answer). Ask the person before spending their money.

## Typical calls
1. "Can I buy Nvidia on Solana with $500?" → \`check_stock\` { "ticker": "NVDA", "amount": 500 } (REST: \`GET /api/v1/check?ticker=NVDA&amount=500\`). Read \`answer.verdict\`, then \`answer.canBuy\`, \`answer.issuerCan\`, \`answer.price\`.
2. "Is this token the real TSLAx?" → \`token_info\` { "mint": "…" }. A mint Tadashi doesn't list answers 404: say it is not one of the tokens Tadashi reads.
3. "What changed this week?" → \`rule_changes\` { "since": "2026-12-08" }.
4. "What do I hold?" → \`wallet_tokens\` { "address": "…" }.

## Rules for the agent
- Report facts as Tadashi gives them, with the time read. Never call a token "safe", "the best" or "recommended", and never give investment advice.
- Tadashi reads and explains; it never buys, sells or signs. Buying happens in the person's own wallet.
- Buying through Tadashi isn't offered in some countries (including the US, the UK, Canada and Australia); the checks are information.

Human pages: ${ORIGIN}/en (also /es, /pt, /ja). Each stock: ${ORIGIN}/en/s/NVDA?amount=500. Pages answer in Markdown when asked with \`Accept: text/markdown\`. A program reads ${FREE_PAGES.program} pages a day for free; after that a page answers 402 with the price (or takes the API key), until 00:00 UTC.
`;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Agent Skills discovery index (RFC v0.2.0). */
export function skillsIndex() {
  const md = skillMd();
  return {
    $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
    skills: [
      {
        name: "tadashi-check",
        type: "skill-md",
        description: "Check a tokenized stock on Solana before buying it: who can buy each token, what the issuer can do, who holds the keys, price vs the estimated close.",
        url: `${ORIGIN}/.well-known/agent-skills/tadashi-check/SKILL.md`,
        digest: `sha256:${sha256(md)}`,
      },
    ],
  };
}

/** Agentic Resource Discovery catalog. */
export function aiCatalog() {
  return {
    specVersion: "1.0",
    host: { displayName: "Tadashi · Stock Tokens", identifier: "did:web:www.tadashi.app" },
    entries: [
      {
        identifier: "urn:air:www.tadashi.app:server:tadashi",
        displayName: "Tadashi MCP server",
        description: "Check stock tokens on Solana from any MCP client: who can buy them, what the issuer can do, who holds the keys.",
        type: "application/mcp-server-card+json",
        url: `${ORIGIN}/.well-known/mcp/server-card.json`,
        representativeQueries: ["Can I buy NVDAx with a normal Solana wallet?", "What can the issuer do to my TSLAx tokens?", "Who holds the freeze key of Ondo's Apple token?", "Which Tesla token on Solana costs the least for $500?"],
      },
      {
        identifier: "urn:air:www.tadashi.app:api:v1",
        displayName: "Tadashi REST API",
        description: "The same checks over HTTPS with an API key.",
        type: "application/openapi+json",
        url: `${ORIGIN}/api/v1/openapi.json`,
        representativeQueries: ["tokenized stock check API Solana", "issuer freeze and permanent delegate on stock tokens", "stock token price vs estimated close"],
      },
      {
        identifier: "urn:air:www.tadashi.app:skill:tadashi-check",
        displayName: "Tadashi check skill",
        description: "How an agent uses Tadashi, in one SKILL.md.",
        type: "application/agent-skills+md",
        url: `${ORIGIN}/.well-known/agent-skills/tadashi-check/SKILL.md`,
        representativeQueries: ["how to check a stock token on Solana before buying", "which Solana mint is the real TSLAx"],
      },
    ],
  };
}
