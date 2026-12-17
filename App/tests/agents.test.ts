import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
// The paid endpoints, as the MCP server sees them: it must pass the caller's key and address through.
const seen: Request[] = [];
const fake = (body: unknown) => async (req: Request) => { seen.push(req); 
  if (req.headers.get("PAYMENT-SIGNATURE")) return Response.json(body, { headers: { "PAYMENT-RESPONSE": btoa(JSON.stringify({ success: true, transaction: "sig" })) } });
  if (!req.headers.get("authorization")) return Response.json({}, { status: 402, headers: { "PAYMENT-REQUIRED": btoa(JSON.stringify({ x402Version: 2, error: "Pay, or get a key at /en/developers#key", resource: { url: "x" }, accepts: [{ scheme: "exact" }] })) } });
  return Response.json(body, { status: req.headers.get("authorization") === "Bearer tds_good" ? 200 : 401 });
};
vi.mock("@/app/api/v1/check/route", () => ({ GET: fake({ ticker: "NVDA", answer: { verdict: "You can buy 3 of the 4 Nvidia tokens." } }) }));
vi.mock("@/app/api/v1/tokens/route", () => ({ GET: fake({ tokens: [] }) }));
vi.mock("@/app/api/v1/tokens/[mint]/route", () => ({ GET: fake({ mint: "x" }) }));
vi.mock("@/app/api/v1/changes/route", () => ({ GET: fake({ changes: [] }) }));
vi.mock("@/app/api/v1/wallet/[address]/route", () => ({ GET: fake({ holdings: [] }) }));

const { apiCatalog, serverCard, skillMd, skillsIndex, aiCatalog, MCP_TOOLS } = await import("@/lib/agents/discovery");
const { POST } = await import("@/app/api/mcp/route");

const rpc = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("https://www.tadashi.app/api/mcp", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }));

describe("what agents read to find Tadashi", () => {
  it("API catalog, server card, skills index and AI catalog have the fields the standards ask for", () => {
    const entry = apiCatalog().linkset[0];
    expect(entry.anchor).toMatch(/^https:\/\/www\.tadashi\.app\/api\/v1$/);
    expect(entry["service-desc"][0].href).toMatch(/openapi\.json$/);
    expect(entry["service-doc"][0].href).toMatch(/developers$/);
    expect(entry.status[0].href).toMatch(/health$/);
    const card = serverCard();
    expect(card.serverInfo.name).toBe("tadashi");
    expect(card.transport.endpoint).toBe("https://www.tadashi.app/api/mcp");
    expect(card.tools.map((t) => t.name)).toEqual(MCP_TOOLS.map((t) => t.name));
    const idx = skillsIndex();
    expect(idx.$schema).toBe("https://schemas.agentskills.io/discovery/0.2.0/schema.json"); // clients reject an unknown one
    expect(idx.skills[0].digest).toBe(`sha256:${createHash("sha256").update(skillMd()).digest("hex")}`);
    for (const e of aiCatalog().entries) {
      expect(e.identifier).toMatch(/^urn:air:www\.tadashi\.app:[a-z]+:[a-z0-9-]+$/);
      expect(e.representativeQueries.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("the skill never words a token as safe, best or recommended", () => {
    expect(skillMd()).not.toMatch(/\b(is|it's) (safe|the best|recommended)\b/i);
  });
});

describe("MCP batches", () => {
  it("answers a few messages in order and refuses a flood", async () => {
    const ping = (id: number) => ({ jsonrpc: "2.0", id, method: "ping" });
    const few = await rpc([ping(1), ping(2)]);
    expect(((await few.json()) as { id: number }[]).map((r) => r.id)).toEqual([1, 2]);
    expect((await rpc(Array.from({ length: 11 }, (_, i) => ping(i)))).status).toBe(400);
    expect((await rpc([])).status).toBe(400);
  });
});

describe("robots.txt", () => {
  it("lets AI search and answer but not train, and still points to the sitemap and the agent files", async () => {
    const { GET } = await import("@/app/robots.txt/route");
    const txt = await GET().text();
    expect(txt).toContain("Content-Signal: search=yes, ai-input=yes, ai-train=no");
    expect(txt).toMatch(/^Disallow: \/api\/$/m);
    expect(txt).toMatch(/^Allow: \/api\/mcp$/m);
    expect(txt).toContain("Sitemap: https://www.tadashi.app/sitemap.xml");
  });
});

describe("WebMCP", () => {
  it("registers its read-only tools as the page loads, and does nothing in browsers without the API", async () => {
    const { WEB_MCP_SCRIPT } = await import("@/lib/agents/web-mcp");
    const run = (document: unknown) => new Function("document", "navigator", "location", WEB_MCP_SCRIPT)(document, {}, { pathname: "/es", href: "x", assign() {} });
    expect(() => run({})).not.toThrow();
    const tools: { name: string; execute: (i: unknown) => Promise<{ content: { text: string }[] }> }[] = [];
    run({ modelContext: { registerTool: async (t: never) => { tools.push(t); } } });
    expect(tools.map((t) => t.name)).toEqual(["tadashi_list_stocks", "tadashi_open_check", "tadashi_read_page"]);
    expect(JSON.parse((await tools[0].execute({})).content[0].text)[0].ticker).toBe("NVDA");
    expect((await tools[1].execute({ ticker: "tsla", amount: 50 })).content[0].text).toContain("/es/s/TSLA?amount=50");
    expect((await tools[1].execute({ ticker: "XXXX" })).content[0].text).toContain("doesn't cover");
  });
});

describe("MCP server", () => {
  it("initializes, lists read-only tools, and answers pings", async () => {
    const init = await (await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } })).json();
    expect(init.result.protocolVersion).toBe("2025-06-18");
    expect(init.result.capabilities.tools).toBeTruthy();
    expect((await rpc({ jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
    const list = await (await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
    expect(list.result.tools.map((t: { name: string }) => t.name)).toContain("check_stock");
    expect(list.result.tools.every((t: { annotations: { readOnlyHint: boolean } }) => t.annotations.readOnlyHint)).toBe(true);
    expect((await (await rpc({ jsonrpc: "2.0", id: 3, method: "ping" })).json()).result).toEqual({});
  });

  it("a tool call without a key says how to get one; with a key it runs the paid endpoint with that key", async () => {
    const no = await (await rpc({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "check_stock", arguments: { ticker: "NVDA" } } })).json();
    expect(no.result.isError).toBe(true);
    expect(no.result.content[0].text).toMatch(/developers/);
    // The x402 MCP transport: the terms in both places, and the payment in _meta.
    expect(no.result.structuredContent).toMatchObject({ x402Version: 2, resource: { url: "mcp://tool/check_stock" }, accepts: [{ scheme: "exact" }] });
    expect(JSON.parse(no.result.content[0].text)).toEqual(no.result.structuredContent);
    const paid = await (await rpc({ jsonrpc: "2.0", id: 8, method: "tools/call", params: { name: "check_stock", arguments: { ticker: "NVDA" }, _meta: { "x402/payment": { x402Version: 2 } } } })).json();
    expect(paid.result.isError).toBe(false);
    expect(paid.result._meta["x402/payment-response"].success).toBe(true);
    seen.length = 0;
    const yes = await (await rpc({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "check_stock", arguments: { ticker: "nvda", amount: 50 } } }, { authorization: "Bearer tds_good", "x-forwarded-for": "198.51.100.7" })).json();
    expect(yes.result.isError).toBe(false);
    expect(yes.result.content[0].text).toMatch(/^You can buy 3 of the 4/);
    expect(seen[0].url).toContain("/api/v1/check?ticker=NVDA&amount=50");
    expect(seen[0].headers.get("x-forwarded-for")).toBe("198.51.100.7");
    const bad = await (await rpc({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "list_tokens", arguments: {} } }, { authorization: "Bearer tds_wrong" })).json();
    expect(bad.result.isError).toBe(true);
    const unknown = await (await rpc({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "buy", arguments: {} } }, { authorization: "Bearer tds_good" })).json();
    expect(unknown.error.code).toBe(-32602);
  });
});
