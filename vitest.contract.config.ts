import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    allowOnly: false,
    include: ["packages/server/tests/contract/**/*.test.ts"],
    testTimeout: 5_000,
  },
});
