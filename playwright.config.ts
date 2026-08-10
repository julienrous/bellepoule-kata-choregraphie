import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  forbidOnly: true,
  fullyParallel: false,
  retries: 0,
  timeout: 30_000,
  use: {
    baseURL: "http://127.0.0.1:8420",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node packages/server/dist/standalone.js",
    env: {
      KCSL_DATA_DIR: "test-results/runtime-data",
    },
    reuseExistingServer: false,
    stderr: "pipe",
    stdout: "pipe",
    timeout: 30_000,
    url: "http://127.0.0.1:8420/api/health",
  },
  workers: 1,
});
