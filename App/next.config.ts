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
  },
  partialPrefetching: true,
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
