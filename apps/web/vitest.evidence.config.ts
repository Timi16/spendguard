import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "node", include: ["evidence/*.evidence.ts"], testTimeout: 900_000, hookTimeout: 900_000 },
});
