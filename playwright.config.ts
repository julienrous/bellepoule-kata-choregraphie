import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

const runtimeDataDirectory = resolve(tmpdir(), "kcsl-e2e-runtime-data");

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
      KCSL_DATA_DIR: runtimeDataDirectory,
    },
    reuseExistingServer: false,
    stderr: "pipe",
    stdout: "pipe",
    timeout: 30_000,
    url: "http://127.0.0.1:8420/api/health",
  },
  workers: 1,
});
