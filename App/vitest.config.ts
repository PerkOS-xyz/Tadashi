import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Unit tests for the logic of a check. No network: providers are mocked in the tests that need them.
export default defineConfig({
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
  resolve: {
    alias: [
      { find: "server-only", replacement: here("./tests/stubs/server-only.ts") },
      { find: "next/cache", replacement: here("./tests/stubs/next-cache.ts") },
      { find: /^@\//, replacement: here("./") },
    ],
  },
});
