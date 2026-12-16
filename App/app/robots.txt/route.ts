/**
 * Pages are open to search engines; the API is not, except what agents read to find it. Receipts opt out per page
 * (noindex). Content-Signal (contentsignals.org): AI may search and answer with this content, not train on it.
 * A route and not app/robots.ts: Next's robots file has no field for Content-Signal.
 */
const ROBOTS = `User-Agent: *
Content-Signal: search=yes, ai-input=yes, ai-train=no
Allow: /
Allow: /api/mcp
Allow: /api/v1/openapi.json
Allow: /.well-known/
Disallow: /api/

Host: https://www.tadashi.app
Sitemap: https://www.tadashi.app/sitemap.xml
`;

export function GET() {
  return new Response(ROBOTS, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
