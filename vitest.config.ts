import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@kcsl/shared": fileURLToPath(
        new URL("./packages/shared/src", import.meta.url),
      ),
      "@kcsl/server": fileURLToPath(
        new URL("./packages/server/src", import.meta.url),
      ),
    },
  },
  test: {
    allowOnly: false,
    fileParallelism: false,
    include: [
      "packages/shared/tests/**/*.test.ts",
      "packages/server/tests/*.test.ts",
    ],
    testTimeout: 5_000,
  },
});
