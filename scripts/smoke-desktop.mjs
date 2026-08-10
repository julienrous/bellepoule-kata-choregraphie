import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

import { chromium } from "@playwright/test";

const execFileAsync = promisify(execFile);
const mode = process.argv[2];
if (mode !== "development" && mode !== "packaged" && mode !== "release") {
  throw new Error("Le smoke attend le mode development, packaged ou release.");
}

const repositoryRoot = process.cwd();
const debugPort = 9_223;
const startedAt = performance.now();
const maximumReadyTimeMs = mode === "release" ? 30_000 : 15_000;
let browser;
let standardOutput = "";
let standardError = "";

function packagedExecutablePath() {
  const candidates =
    process.platform === "win32"
      ? [
          resolve(
            repositoryRoot,
            "release/win-unpacked/Kata-Choregraphie-SL.exe",
          ),
        ]
      : [
          resolve(
            repositoryRoot,
            "release/linux-unpacked/Kata-Choregraphie-SL",
          ),
          resolve(
            repositoryRoot,
            "release/linux-unpacked/kata-choregraphie-sl",
          ),
        ];
  const executablePath = candidates.find((candidate) => existsSync(candidate));
  if (executablePath === undefined) {
    throw new Error(
      `Binaire unpacked introuvable. Chemins vérifiés: ${candidates.join(", ")}`,
    );
  }
  return executablePath;
}

function launchCommand() {
  if (mode === "release") {
    const executable = process.env.KCSL_EXECUTABLE;
    if (!executable || !existsSync(resolve(repositoryRoot, executable))) {
      throw new Error("KCSL_EXECUTABLE doit désigner un artefact de release.");
    }
    return {
      args: [`--remote-debugging-port=${debugPort}`],
      command: resolve(repositoryRoot, executable),
    };
  }
  if (mode === "packaged") {
    return {
      args: [`--remote-debugging-port=${debugPort}`],
      command: packagedExecutablePath(),
    };
  }

  const npmCliPath = process.env.npm_execpath;
  if (npmCliPath === undefined) {
    throw new Error(
      "Le chemin du CLI npm est indisponible. Lancez ce smoke avec npm.",
    );
  }
  return {
    args: [npmCliPath, "run", "dev"],
    command: process.execPath,
  };
}

const launch = launchCommand();
const child = spawn(launch.command, launch.args, {
  cwd: repositoryRoot,
  detached: true,
  env: {
    ...process.env,
    KCSL_REMOTE_DEBUGGING_PORT: String(debugPort),
  },
  stdio: ["ignore", "pipe", "pipe"],
});

child.stdout.setEncoding("utf8");
child.stderr.setEncoding("utf8");
child.stdout.on("data", (chunk) => {
  standardOutput += chunk;
});
child.stderr.on("data", (chunk) => {
  standardError += chunk;
});

async function runningHealth() {
  for (let port = 8_420; port <= 8_430; port += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);
      const health = await response.json();
      if (response.ok && health.ok === true && health.port === port) {
        return { port };
      }
    } catch {
      // The desktop server has not started on this port yet.
    }
  }
  return undefined;
}

async function electronPageTarget(expectedPort) {
  try {
    const response = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
    if (!response.ok) {
      return undefined;
    }
    const targets = await response.json();
    return targets.find(
      (target) =>
        target.type === "page" &&
        target.url === `http://127.0.0.1:${expectedPort}/table`,
    );
  } catch {
    return undefined;
  }
}

async function waitForDesktop() {
  while (performance.now() - startedAt < maximumReadyTimeMs) {
    if (child.exitCode !== null) {
      throw new Error(
        `Le processus desktop s'est arrêté avec ${child.exitCode}.`,
      );
    }
    const health = await runningHealth();
    if (
      health !== undefined &&
      (await electronPageTarget(health.port)) !== undefined
    ) {
      return health;
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
  throw new Error(
    `Le desktop ${mode} n'a pas ouvert sa fenêtre en moins de ${maximumReadyTimeMs / 1_000} secondes.`,
  );
}

async function stopProcessTree() {
  if (child.exitCode === null && child.pid !== undefined) {
    if (process.platform === "win32") {
      await execFileAsync("taskkill", [
        "/PID",
        String(child.pid),
        "/T",
        "/F",
      ]).catch(() => undefined);
    } else {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
      }
      const exited = await Promise.race([
        once(child, "exit").then(() => true),
        new Promise((resolveWait) => {
          const timer = setTimeout(() => resolveWait(false), 3_000);
          timer.unref();
        }),
      ]);
      if (!exited) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch (error) {
          if (error.code !== "ESRCH") throw error;
        }
      }
    }
  }

  child.stdout.destroy();
  child.stderr.destroy();
  child.unref();
}

async function closeBrowserConnection() {
  if (browser === undefined) return;
  await Promise.race([
    browser.close().catch(() => undefined),
    new Promise((resolveWait) => {
      const timer = setTimeout(resolveWait, 3_000);
      timer.unref();
    }),
  ]);
}

try {
  const health = await waitForDesktop();
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${debugPort}`);
  const page = browser
    .contexts()
    .flatMap((context) => context.pages())
    .find(
      (candidate) =>
        candidate.url() === `http://127.0.0.1:${health.port}/table`,
    );
  if (page === undefined) {
    throw new Error("La BrowserWindow Electron est introuvable via DevTools.");
  }

  page.setDefaultTimeout(
    Math.max(100, maximumReadyTimeMs - (performance.now() - startedAt)),
  );
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });
  await page.getByTestId("foundation-title").waitFor();
  await page.waitForTimeout(100);
  if (consoleErrors.length > 0) {
    throw new Error(`Erreurs console: ${consoleErrors.join(" | ")}`);
  }

  const readyInMs = Math.round(performance.now() - startedAt);
  if (readyInMs >= maximumReadyTimeMs) {
    throw new Error(`La fenêtre desktop a demandé ${readyInMs} ms.`);
  }
  console.log(
    `Desktop ${mode} ready on ${process.platform} at port ${health.port} in ${readyInMs} ms.`,
  );
} catch (error) {
  console.error(standardOutput);
  console.error(standardError);
  throw error;
} finally {
  await stopProcessTree();
  await closeBrowserConnection();
}
