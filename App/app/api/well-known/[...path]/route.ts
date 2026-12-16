import { agentRegistrationOn, authorizationServer, protectedResource } from "@/lib/agents/identity";
import { aiCatalog, apiCatalog, serverCard, skillMd, skillsIndex } from "@/lib/agents/discovery";

// /.well-known/* for agents (rewritten here by next.config.ts). Public, the same for everyone, cacheable.
const CORS = { "access-control-allow-origin": "*", "cache-control": "public, max-age=300, s-maxage=3600" };
const json = (body: unknown, type = "application/json") => new Response(JSON.stringify(body, null, 2), { headers: { "content-type": type, ...CORS } });

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const path = (await ctx.params).path.join("/");
  switch (path) {
    case "api-catalog": return json(apiCatalog(), "application/linkset+json");
    case "mcp.json":
    case "mcp/server-card.json":
    case "mcp/server-cards.json": return json(path.endsWith("cards.json") ? { servers: [serverCard()] } : serverCard());
    case "agent-skills/index.json":
    case "skills/index.json": return json(skillsIndex());
    case "agent-skills/tadashi-check/SKILL.md":
    case "skills/tadashi-check/SKILL.md": return new Response(skillMd(), { headers: { "content-type": "text/markdown; charset=utf-8", ...CORS } });
    case "ai-catalog.json": return json(aiCatalog());
    // Only while agents can really register.
    case "oauth-protected-resource": if (agentRegistrationOn()) return json(protectedResource()); break;
    case "oauth-authorization-server": if (agentRegistrationOn()) return json(authorizationServer()); break;
  }
  return new Response("Not found", { status: 404, headers: CORS });
}
