import type { NextConfig } from "next";

/**
 * Every address: never inside someone else's frame (a hidden frame over the buy button is how clickjacking gets a wallet
 * signature), no MIME sniffing, no full addresses sent to other sites. The microphone is for Aun, on Tadashi's own pages.
 */
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Share images read their fonts and background art from assets/ at request time.
  outputFileTracingIncludes: {
    "/[lang]/opengraph-image": ["./assets/**/*"],
    "/[lang]/s/[ticker]/opengraph-image": ["./assets/**/*"],
    "/[lang]/r/[id]/opengraph-image": ["./assets/**/*"],
    "/api/story/[lang]/[ticker]": ["./assets/**/*"],
    "/api/wallet-card/[lang]": ["./assets/**/*"],
  },
  partialPrefetching: true,
  // People look for the API at /api: the page is /developers.
  // What agents read to find Tadashi (lib/agents/discovery.ts).
  async rewrites() {
    return [{ source: "/.well-known/:path*", destination: "/api/well-known/:path*" }];
  },
  // The home pages point agents to the API catalog, the docs, the OpenAPI spec and the MCP server card (RFC 8288).
  async headers() {
    const link = [
      '</.well-known/api-catalog>; rel="api-catalog"',
      '</en/developers>; rel="service-doc"',
      '</api/v1/openapi.json>; rel="service-desc"; type="application/json"',
      '</.well-known/mcp/server-card.json>; rel="describedby"; type="application/json"',
      '</.well-known/agent-skills/index.json>; rel="describedby"; type="application/json"',
      '</auth.md>; rel="describedby"; type="text/markdown"',
    ].join(", ");
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      { source: "/", headers: [{ key: "Link", value: link }, { key: "Vary", value: "Accept" }] },
      { source: "/:lang(en|es|pt|ja)", headers: [{ key: "Link", value: link }, { key: "Vary", value: "Accept" }] },
      { source: "/:lang(en|es|pt|ja)/:path*", headers: [{ key: "Vary", value: "Accept" }] },
    ];
  },
  async redirects() {
    return [{ source: "/:lang(en|es|pt|ja)/api", destination: "/:lang/developers", permanent: true }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
