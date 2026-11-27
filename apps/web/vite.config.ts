import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // Some wallet libraries reference Node's `global`.
  define: { global: "globalThis" },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
