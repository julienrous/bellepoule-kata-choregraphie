import { _electron as electron, expect, test } from "@playwright/test";
import { resolve } from "node:path";

const repositoryRoot = resolve(import.meta.dirname, "../..");

test("G0-FND-10 table page renders non-empty French content", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  const response = await page.goto("/table");
  expect(response?.status()).toBe(200);
  await expect(page.getByTestId("foundation-title")).toHaveText(
    "Kata · Chorégraphie",
  );
  await expect(page.locator("body")).not.toHaveText("");
  await page.screenshot({
    fullPage: true,
    path: resolve(repositoryRoot, "test-results/g0-table.png"),
  });
  expect(consoleErrors).toEqual([]);
});

test("G0-FND-06 Electron loads the table through HTTP", async () => {
  const electronApp = await electron.launch({
    args: [resolve(repositoryRoot, "packages/desktop")],
    cwd: repositoryRoot,
    env: {
      ...process.env,
      KCSL_FRONTEND_MODE: "static",
      NODE_ENV: "test",
    },
  });

  try {
    const window = await electronApp.firstWindow();
    await window.waitForLoadState("domcontentloaded");
    expect(window.url()).toMatch(
      /^http:\/\/127\.0\.0\.1:84(?:2\d|30)\/table$/u,
    );
    expect(window.url().startsWith("file://")).toBe(false);
    await expect(window.getByTestId("foundation-title")).toHaveText(
      "Kata · Chorégraphie",
    );
    await window.screenshot({
      fullPage: true,
      path: resolve(repositoryRoot, "test-results/g0-electron.png"),
    });
  } finally {
    await electronApp.close();
  }
});
