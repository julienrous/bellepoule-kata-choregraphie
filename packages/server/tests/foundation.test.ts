import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { promisify } from "node:util";

import { afterEach, describe, expect, test } from "vitest";

import { startServer, type RunningServer } from "../src/index.js";

const execFileAsync = promisify(execFile);
const repositoryRoot = resolve(import.meta.dirname, "../../..");
const runningServers: RunningServer[] = [];
const blockers: Server[] = [];

async function occupyPort(port: number): Promise<Server> {
  const blocker = createServer();
  await new Promise<void>((resolveListen, rejectListen) => {
    blocker.once("error", rejectListen);
    blocker.listen(port, "0.0.0.0", resolveListen);
  });
  blockers.push(blocker);
  return blocker;
}

async function closeBlocker(blocker: Server): Promise<void> {
  await new Promise<void>((resolveClose, rejectClose) => {
    blocker.close((error) =>
      error === undefined ? resolveClose() : rejectClose(error),
    );
  });
}

afterEach(async () => {
  await Promise.all(
    runningServers.splice(0).map(async (server) => server.close()),
  );
  await Promise.all(blockers.splice(0).map(closeBlocker));
});

describe("server and repository foundations", () => {
  test("G0-FND-03/04/05/07/08/09 foundations are executable", async () => {
    const server = await startServer({ frontendMode: "test" });
    runningServers.push(server);
    expect(server.port).toBe(8420);

    const rootResponse = await fetch(`${server.origin}/`, {
      redirect: "manual",
    });
    expect(rootResponse.status).toBe(302);
    expect(rootResponse.headers.get("location")).toBe("/table");

    const tableResponse = await fetch(`${server.origin}/table`);
    expect(tableResponse.status).toBe(200);
    expect(tableResponse.headers.get("content-type")).toContain("text/html");
    expect((await tableResponse.text()).trim().length).toBeGreaterThan(0);

    const healthResponse = await fetch(`${server.origin}/api/health`);
    expect(healthResponse.status).toBe(200);
    expect(await healthResponse.json()).toMatchObject({ ok: true, port: 8420 });

    await server.close();
    runningServers.pop();

    await occupyPort(8420);
    const fallbackServer = await startServer({ frontendMode: "test" });
    runningServers.push(fallbackServer);
    expect(fallbackServer.port).toBe(8421);
    const fallbackHealth = await fetch(`${fallbackServer.origin}/api/health`);
    expect(await fallbackHealth.json()).toMatchObject({ ok: true, port: 8421 });

    await fallbackServer.close();
    runningServers.pop();
    await Promise.all(blockers.splice(0).map(closeBlocker));

    await Promise.all(
      Array.from({ length: 11 }, (_, index) => occupyPort(8420 + index)),
    );
    await expect(startServer({ frontendMode: "test" })).rejects.toThrow(
      "Aucun port disponible entre 8420 et 8430.",
    );

    const requiredFiles = [
      "README.md",
      "BACKLOG.md",
      ".github/workflows/ci.yml",
      ".github/workflows/release.yml",
    ];
    for (const file of requiredFiles) {
      expect(
        existsSync(resolve(repositoryRoot, file)),
        `${file} must exist`,
      ).toBe(true);
    }

    const backlog = await readFile(
      resolve(repositoryRoot, "BACKLOG.md"),
      "utf8",
    );
    expect(backlog).toContain("## v2");
    expect(backlog).toContain("## Spec issues");
    expect(backlog).toContain("## Code provenance");

    const rootLicenseNames = [
      "LICENSE",
      "LICENSE.md",
      "LICENSE.txt",
      "LICENCE",
      "LICENCE.md",
      "LICENCE.txt",
    ];
    for (const file of rootLicenseNames) {
      expect(
        existsSync(resolve(repositoryRoot, file)),
        `${file} must be absent`,
      ).toBe(false);
    }

    const baseConfig = JSON.parse(
      await readFile(resolve(repositoryRoot, "tsconfig.base.json"), "utf8"),
    ) as {
      compilerOptions?: {
        paths?: Record<string, string[]>;
        strict?: boolean;
      };
      references?: unknown;
    };
    expect(baseConfig.compilerOptions?.strict).toBe(true);
    expect(baseConfig.compilerOptions?.paths?.["@kcsl/shared"]).toEqual([
      "./packages/shared/src/index.ts",
    ]);
    expect(baseConfig.compilerOptions?.paths?.["@kcsl/shared/*"]).toEqual([
      "./packages/shared/src/*",
    ]);
    expect(baseConfig).not.toHaveProperty("references");

    for (const packageName of ["shared", "server", "frontend", "desktop"]) {
      const packageConfig = JSON.parse(
        await readFile(
          resolve(repositoryRoot, `packages/${packageName}/tsconfig.json`),
          "utf8",
        ),
      ) as { compilerOptions?: { strict?: boolean }; references?: unknown };
      expect(
        packageConfig.compilerOptions?.strict,
        `${packageName} must enable strict`,
      ).toBe(true);
      expect(packageConfig).not.toHaveProperty("references");
    }

    await execFileAsync(
      process.execPath,
      ["scripts/check-test-integrity.mjs"],
      {
        cwd: repositoryRoot,
      },
    );
    await execFileAsync(process.execPath, ["scripts/check-no-native.mjs"], {
      cwd: repositoryRoot,
    });

    const nativeFixturePath = await mkdtemp(
      resolve(tmpdir(), "kcsl-native-fixture-"),
    );
    try {
      await writeFile(
        resolve(nativeFixturePath, "native-addon.node"),
        "test fixture",
        "utf8",
      );
      await expect(
        execFileAsync(
          process.execPath,
          ["scripts/check-no-native.mjs", "--package-root", nativeFixturePath],
          { cwd: repositoryRoot },
        ),
      ).rejects.toThrow();
    } finally {
      await rm(nativeFixturePath, { force: true, recursive: true });
    }
  });
});
