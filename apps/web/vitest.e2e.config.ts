import { defineConfig } from "vitest/config";

// End-to-end tests against the contracts deployed on Stellar Testnet.
// They create a fresh funded account each run:  pnpm e2e
export default defineConfig({
  test: {
    environment: "node",
    include: ["e2e/**/*.e2e.ts"],
    testTimeout: 240_000,
    hookTimeout: 240_000,
    fileParallelism: false,
  },
});
