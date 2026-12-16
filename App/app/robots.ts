import type { MetadataRoute } from "next";

/** Pages are open to search engines; the API is not, except what agents read to find it. Receipts opt out per page (noindex). */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/api/mcp", "/api/v1/openapi.json", "/.well-known/"], disallow: "/api/" }],
    sitemap: "https://www.tadashi.app/sitemap.xml",
    host: "https://www.tadashi.app",
  };
}
