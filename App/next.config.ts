import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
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
