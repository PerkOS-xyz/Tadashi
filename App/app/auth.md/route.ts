import { authMd } from "@/lib/agents/auth-md";

/** How an AI agent registers by itself and gets a key. The same for everyone. */
export function GET() {
  return new Response(authMd(), {
    headers: { "content-type": "text/markdown; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "public, max-age=300, s-maxage=3600" },
  });
}
