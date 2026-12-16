// How Tadashi's paid calls describe themselves to the catalogs where agents look for services (the "bazaar" extension
// of x402 v2). It travels inside the 402; a client that pays sends it back with the payment, and the facilitator lists
// the call after a payment that went through. Pure: no I/O. The shape is the one the official library writes and checks.
import { MCP_TOOLS } from "@/lib/agents/discovery";

/** Names and tags: 32 characters at most, five tags. */
export const SERVICE = { serviceName: "Tadashi", tags: ["solana", "tokenized stocks", "token check", "market data"], iconUrl: "https://www.tadashi.app/icon.svg" };

const MINT = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
const WALLET = "CsVdJ8WH8Q9eHSTRpwtwN3TYApm24QnLKYUMNxJ3DaED";
type Props = Record<string, { type: string; description: string; enum?: string[] }>;
interface Call { description: string; template?: string; path?: Record<string, string>; query?: Record<string, unknown>; props?: Props; required?: string[]; example: Record<string, unknown> }

const text = (description: string) => ({ type: "string", description });
const CHECK_EXAMPLE = { ticker: "NVDA", amountUsd: 500, answer: { verdict: "…", canBuy: "…", issuerCan: "…", price: "…" }, tokens: [{ symbol: "NVDAx", issuer: "xStocks", canBuy: true }] };
const TOKEN_EXAMPLE = { token: { symbol: "NVDAx", issuer: "xStocks", mint: MINT, access: "open" } };

const CALLS: [RegExp, Call][] = [
  [/^\/api\/v1\/check$/, {
    description: "Check a tokenized stock on Solana before buying it, for an amount in USD: which of its tokens a normal wallet can buy, what each issuer can do to them (freeze, pause, move), and the all-in price against the stock's estimated close.",
    query: { ticker: "NVDA", amount: 500, lang: "en" },
    props: { ticker: text("The stock, e.g. NVDA, TSLA, SPY."), amount: { type: "number", description: "US dollars to put in, 1 to 100000. Default 500." }, lang: { type: "string", enum: ["en", "es", "pt", "ja"], description: "Language of the plain-words answer." } },
    required: ["ticker"], example: CHECK_EXAMPLE,
  }],
  [/^\/api\/v1\/tokens$/, {
    description: "Every stock token on Solana that Tadashi reads: issuer, mint, who can buy it, what the issuer can do to it and who holds those keys, read from the chain.",
    query: { ticker: "NVDA" }, props: { ticker: text("Only this stock's tokens. Leave it out for all of them.") }, example: { count: 36, tokens: [TOKEN_EXAMPLE.token] },
  }],
  [/^\/api\/v1\/tokens\/([^/]+)$/, {
    description: "One stock token by its Solana mint address: whether a normal wallet can hold it, what its issuer can do to it and who holds the keys, read from the mint.",
    template: "/api/v1/tokens/:mint", path: { mint: MINT }, example: TOKEN_EXAMPLE,
  }],
  [/^\/api\/v1\/wallet\/([^/]+)$/, {
    description: "The stock tokens a Solana wallet holds, and what each issuer can do to them. Public data, read-only.",
    template: "/api/v1/wallet/:address", path: { address: WALLET }, example: { owner: WALLET, count: 1, holdings: [{ symbol: "NVDAx", amount: 1.5 }] },
  }],
  [/^\/api\/v1\/changes$/, {
    description: "What changed in the on-chain rules of stock tokens on Solana since a date: freezes, pauses, issuer powers, key holders, balance adjustments. Read hourly.",
    query: { since: "2026-12-01" }, props: { since: text("ISO date or time. Default: 30 days ago."), ticker: text("Only this stock's tokens."), mint: text("Only this token.") }, example: { count: 1, changes: [{ symbol: "NVDAx", field: "freeze", from: false, to: true }] },
  }],
];

const DIALECT = "https://json-schema.org/draft/2020-12/schema";
const output = (example: Record<string, unknown>) => ({ type: "json", example });
const OUTPUT_SCHEMA = { type: "object", properties: { type: { type: "string" }, example: { type: "object" } }, required: ["type"] };
const schema = (input: object, required: string[]) => ({ $schema: DIALECT, type: "object", properties: { input: { type: "object", properties: input, required, additionalProperties: false }, output: OUTPUT_SCHEMA }, required: ["input"] });

/** What a paid REST call says about itself, or null for a path that isn't one. */
export function catalogEntry(pathname: string): { description: string; extensions: { bazaar: object } } | null {
  const c = CALLS.find(([re]) => re.test(pathname))?.[1];
  if (!c) return null;
  const at = c.path && Object.fromEntries(Object.keys(c.path).map((k) => [k, pathname.split("/").pop()!.slice(0, 64)]));
  return {
    description: c.description,
    extensions: {
      bazaar: {
        ...(c.template ? { routeTemplate: c.template } : {}),
        info: { input: { type: "http", method: "GET", ...(c.query ? { queryParams: c.query } : {}), ...(at ? { pathParams: at } : {}) }, output: output(c.example) },
        schema: schema({
          type: { type: "string", const: "http" }, method: { type: "string", enum: ["GET"] },
          ...(c.props ? { queryParams: { type: "object", properties: c.props, ...(c.required ? { required: c.required } : {}) } } : {}),
          ...(c.path ? { pathParams: { type: "object", properties: Object.fromEntries(Object.keys(c.path).map((k) => [k, { type: "string" }])) } } : {}),
        }, ["type", "method"]),
      },
    },
  };
}

const TOOL_EXAMPLES: Record<string, [args: Record<string, unknown>, answer: Record<string, unknown>]> = {
  check_stock: [{ ticker: "NVDA", amount: 500 }, CHECK_EXAMPLE],
  list_tokens: [{ ticker: "NVDA" }, { count: 5, tokens: [TOKEN_EXAMPLE.token] }],
  token_info: [{ mint: MINT }, TOKEN_EXAMPLE],
  rule_changes: [{ since: "2026-12-01" }, { count: 1, changes: [{ symbol: "NVDAx", field: "freeze", from: false, to: true }] }],
  wallet_tokens: [{ address: WALLET }, { owner: WALLET, count: 1, holdings: [{ symbol: "NVDAx", amount: 1.5 }] }],
};

/** The same for a tool of the MCP server. */
export function toolEntry(name: string): { description: string; extensions: { bazaar: object } } | null {
  const t = MCP_TOOLS.find((x) => x.name === name);
  const ex = TOOL_EXAMPLES[name];
  if (!t || !ex) return null;
  return {
    description: t.description,
    extensions: {
      bazaar: {
        info: { input: { type: "mcp", toolName: t.name, description: t.description, transport: "streamable-http", inputSchema: t.inputSchema, example: ex[0] }, output: output(ex[1]) },
        schema: schema({ type: { type: "string", const: "mcp" }, toolName: { type: "string" }, description: { type: "string" }, transport: { type: "string", enum: ["streamable-http"] }, inputSchema: { type: "object" }, example: { type: "object" } }, ["type", "toolName", "inputSchema"]),
      },
    },
  };
}
