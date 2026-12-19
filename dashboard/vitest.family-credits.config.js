import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["family-credits/src/**/*.test.ts"], environment: "node" },
});
