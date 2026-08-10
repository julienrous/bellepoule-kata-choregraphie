import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";

const repositoryRoot = process.cwd();
const sourceExtensions = new Set([
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
]);
const forbiddenTokens = [
  [".", "only"].join(""),
  [".", "skip"].join(""),
  ["x", "it", "("].join(""),
  ["x", "describe", "("].join(""),
  ["test", ".", "todo"].join(""),
  ["test", ".", "fixme"].join(""),
];

async function listFiles(directory) {
  if (!existsSync(directory)) {
    return [];
  }

  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = resolve(directory, entry.name);
      return entry.isDirectory() ? listFiles(entryPath) : [entryPath];
    }),
  );
  return nested.flat();
}

async function testSourceFiles() {
  const packageFiles = await listFiles(resolve(repositoryRoot, "packages"));
  const e2eFiles = await listFiles(resolve(repositoryRoot, "e2e"));
  return [...packageFiles, ...e2eFiles].filter((file) => {
    const normalized = file.replaceAll("\\", "/");
    return (
      sourceExtensions.has(extname(file)) &&
      (normalized.includes("/tests/") || normalized.includes("/e2e/"))
    );
  });
}

export async function findTestIntegrityIssues() {
  const issues = [];
  for (const file of await testSourceFiles()) {
    const content = await readFile(file, "utf8");
    for (const token of forbiddenTokens) {
      if (content.includes(token)) {
        issues.push(`${file}: forbidden token ${JSON.stringify(token)}`);
      }
    }
  }

  for (const configName of ["vitest.config.ts", "vitest.contract.config.ts"]) {
    const vitestConfig = await readFile(
      resolve(repositoryRoot, configName),
      "utf8",
    );
    if (!/allowOnly\s*:\s*false/u.test(vitestConfig)) {
      issues.push(`${configName} must set allowOnly: false`);
    }
  }

  const playwrightConfig = await readFile(
    resolve(repositoryRoot, "playwright.config.ts"),
    "utf8",
  );
  if (!/forbidOnly\s*:\s*true/u.test(playwrightConfig)) {
    issues.push("playwright.config.ts must set forbidOnly: true");
  }

  return issues;
}

const issues = await findTestIntegrityIssues();
if (issues.length > 0) {
  console.error(issues.join("\n"));
  process.exitCode = 1;
} else {
  console.log("Test integrity check passed.");
}
