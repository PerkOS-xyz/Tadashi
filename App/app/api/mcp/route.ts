import { connection } from "next/server";
import { encode, H_REQUIRED, H_RESPONSE, H_SIGNATURE, MCP_PAYMENT, MCP_PAYMENT_RESPONSE, type PaymentRequired } from "@/lib/x402/protocol";
import { toolEntry } from "@/lib/x402/catalog";
import { DESCRIPTION, MCP_PROTOCOL, MCP_TOOLS, ORIGIN, SERVER_VERSION } from "@/lib/agents/discovery";
import { GET as v1Changes } from "@/app/api/v1/changes/route";
import { GET as v1Check } from "@/app/api/v1/check/route";
import { GET as v1Tokens } from "@/app/api/v1/tokens/route";
import { GET as v1Token } from "@/app/api/v1/tokens/[mint]/route";
import { GET as v1Wallet } from "@/app/api/v1/wallet/[address]/route";

/**
 * Tadashi's MCP server (Streamable HTTP, stateless, JSON responses). Each tool runs the paid REST endpoint it mirrors,
 * with the caller's own API key: the same plans, limits, counting and answers as /api/v1. No key: the tools are listed,
 * and a call can be paid for on its own with x402 (the payment goes in _meta), or says how to get a key.
 */
const SUPPORTED = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-session-id",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-expose-headers": "mcp-protocol-version",
};

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const fail = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Runs a REST endpoint as if called directly, with this request's key. */
// The caller's address goes along (fwd), so the REST door's brake on guessed keys still applies per caller.
async function rest(handler: (req: Request, ctx: never) => Promise<Response>, path: string, c: Caller, params?: Record<string, string>) {
  const req = new Request(`${ORIGIN}${path}`, { headers: { ...c.fwd, ...(c.auth ? { authorization: c.auth } : {}), ...(c.payment ? { [H_SIGNATURE]: c.payment } : {}) } });
  const res = await handler(req, { params: Promise.resolve(params ?? {}) } as never);
  const body = await res.json().catch(() => null);
  return { status: res.status, body, required: res.headers.get(H_REQUIRED), settled: res.headers.get(H_RESPONSE) };
}

interface Caller { auth: string | null; payment?: string; fwd: Record<string, string> }
const decode = (header: string) => JSON.parse(Buffer.from(header, "base64").toString("utf8")) as unknown;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

async function callTool(name: string, args: Record<string, unknown>, c: Caller) {
  let r: Awaited<ReturnType<typeof rest>>;
  switch (name) {
    case "check_stock": {
      const q = new URLSearchParams({ ticker: str(args.ticker).toUpperCase(), amount: String(Number(args.amount) || 500), lang: str(args.lang) || "en" });
      r = await rest(v1Check as never, `/api/v1/check?${q}`, c);
      break;
    }
    case "list_tokens": {
      const t = str(args.ticker).toUpperCase();
      r = await rest(v1Tokens as never, `/api/v1/tokens${t ? `?ticker=${encodeURIComponent(t)}` : ""}`, c);
      break;
    }
    case "token_info": {
      const mint = str(args.mint);
      r = await rest(v1Token as never, `/api/v1/tokens/${encodeURIComponent(mint)}`, c, { mint });
      break;
    }
    case "rule_changes": {
      const since = str(args.since) || new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
      r = await rest(v1Changes as never, `/api/v1/changes?since=${encodeURIComponent(since)}`, c);
      break;
    }
    case "wallet_tokens": {
      const address = str(args.address);
      r = await rest(v1Wallet as never, `/api/v1/wallet/${encodeURIComponent(address)}`, c, { address });
      break;
    }
    default:
      return null;
  }
  // No key and not paid (or not paid well): what it costs, in both places the protocol's MCP transport asks for.
  if (r.status === 402 && r.required) {
    const pr = decode(r.required) as PaymentRequired;
    const listed = toolEntry(name);
    const required = { ...pr, resource: { ...pr.resource, url: `mcp://tool/${name}`, ...(listed ? { description: listed.description } : {}) }, ...(listed ? { extensions: listed.extensions } : {}) };
    return { isError: true, structuredContent: required, content: [{ type: "text", text: JSON.stringify(required) }], ...(r.settled ? { _meta: { [MCP_PAYMENT_RESPONSE]: decode(r.settled) } } : {}) };
  }
  const isError = r.status >= 400;
  const answer = !isError && r.body && typeof r.body === "object" && "answer" in r.body ? (r.body as { answer: { verdict?: string } }).answer : null;
  return {
    isError,
    content: [{ type: "text", text: (answer?.verdict ? `${answer.verdict}\n\n` : "") + JSON.stringify(r.body) }],
    ...(isError || !r.body || typeof r.body !== "object" ? {} : { structuredContent: r.body }),
    ...(r.settled ? { _meta: { [MCP_PAYMENT_RESPONSE]: decode(r.settled) } } : {}),
  };
}

async function handle(msg: Rpc, c: Caller) {
  const { id, method, params } = msg;
  // Notifications (no id) get no answer.
  if (id === undefined) return null;
  switch (method) {
    case "initialize": {
      const asked = str(params?.protocolVersion);
      return ok(id, {
        protocolVersion: SUPPORTED.includes(asked) ? asked : MCP_PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "tadashi", title: "Tadashi · Stock Tokens", version: SERVER_VERSION, websiteUrl: ORIGIN },
        instructions: `${DESCRIPTION} Report facts with the time read; never call a token safe, the best or recommended, and never give investment advice. Tadashi never buys, sells or signs.`,
      });
    }
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, { tools: MCP_TOOLS.map((t) => ({ ...t, annotations: { readOnlyHint: true, openWorldHint: true } })) });
    case "tools/call": {
      const name = str(params?.name);
      const args = params?.arguments && typeof params.arguments === "object" ? (params.arguments as Record<string, unknown>) : {};
      const payment = (params?._meta as Record<string, unknown> | undefined)?.[MCP_PAYMENT];
      const result = await callTool(name, args, !c.auth && payment && typeof payment === "object" ? { ...c, payment: encode(payment) } : c).catch(() => ({ isError: true, content: [{ type: "text", text: "Tadashi couldn't answer right now. Try again in a moment." }] }));
      return result ? ok(id, result) : fail(id, -32602, `Unknown tool: ${name}`);
    }
    case "resources/list":
      return ok(id, { resources: [] });
    case "prompts/list":
      return ok(id, { prompts: [] });
    default:
      return fail(id, -32601, `Method not found: ${method}`);
  }
}

const MAX_BATCH = 10;

export async function POST(req: Request) {
  await connection();
  const fwd: Record<string, string> = {};
  for (const h of ["x-forwarded-for", "x-real-ip"]) { const v = req.headers.get(h); if (v) fwd[h] = v; }
  const c: Caller = { auth: req.headers.get("authorization"), fwd };
  const body = (await req.json().catch(() => undefined)) as Rpc | Rpc[] | undefined;
  if (body === undefined) return Response.json(fail(null, -32700, "Parse error"), { status: 400, headers: CORS });
  const headers = { ...CORS, "cache-control": "no-store", "mcp-protocol-version": MCP_PROTOCOL };
  if (Array.isArray(body)) {
    // One request must not turn into hundreds of reads at once: few messages, one after another.
    if (!body.length || body.length > MAX_BATCH) return Response.json(fail(null, -32600, `Send between 1 and ${MAX_BATCH} messages in a batch`), { status: 400, headers });
    const out: unknown[] = [];
    for (const m of body) { const r = await handle(m, c); if (r) out.push(r); }
    return out.length ? Response.json(out, { headers }) : new Response(null, { status: 202, headers });
  }
  const out = await handle(body, c);
  return out ? Response.json(out, { headers }) : new Response(null, { status: 202, headers });
}

/** No server-sent stream: this server answers each POST directly. */
export async function GET() {
  return new Response(null, { status: 405, headers: { ...CORS, allow: "POST, OPTIONS" } });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
