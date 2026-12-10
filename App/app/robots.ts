import type { MetadataRoute } from "next";

/** Pages are open to search engines; the API is not. Receipts opt out per page (noindex). */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: "/api/" }],
    sitemap: "https://www.tadashi.app/sitemap.xml",
    host: "https://www.tadashi.app",
  };
}
