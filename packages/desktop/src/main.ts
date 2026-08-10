import { existsSync } from "node:fs";
import { resolve } from "node:path";

import {
  startServer,
  type FrontendMode,
  type RunningServer,
} from "@kcsl/server";
import { app, BrowserWindow, dialog } from "electron";

let mainWindow: BrowserWindow | undefined;
let runningServer: RunningServer | undefined;
let shutdownStarted = false;

function firstExistingPath(candidates: string[]): string {
  const candidate = candidates.find((path) => existsSync(path));
  return candidate ?? candidates[0] ?? process.cwd();
}

function frontendRootPath(): string {
  return firstExistingPath([
    resolve(app.getAppPath(), "packages/frontend"),
    resolve(app.getAppPath(), "../frontend"),
    resolve(process.cwd(), "packages/frontend"),
  ]);
}

function frontendDistPath(): string {
  return firstExistingPath([
    resolve(app.getAppPath(), "packages/frontend/dist"),
    resolve(app.getAppPath(), "../frontend/dist"),
    resolve(process.cwd(), "packages/frontend/dist"),
  ]);
}

function requestedFrontendMode(): FrontendMode {
  return process.env.KCSL_DEV_SERVER === "1" ? "development" : "static";
}

async function ensureServer(): Promise<RunningServer> {
  runningServer ??= await startServer({
    dataDirectory: resolve(app.getPath("userData"), "competitions"),
    frontendDistPath: frontendDistPath(),
    frontendMode: requestedFrontendMode(),
    frontendRootPath: frontendRootPath(),
  });
  return runningServer;
}

async function createMainWindow(): Promise<void> {
  const server = await ensureServer();
  mainWindow = new BrowserWindow({
    backgroundColor: "#F6F4EF",
    height: 800,
    minHeight: 640,
    minWidth: 960,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    width: 1280,
  });

  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.on("closed", () => {
    mainWindow = undefined;
  });
  await mainWindow.loadURL(`http://127.0.0.1:${server.port}/table`);
}

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void createMainWindow();
  }
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("before-quit", (event) => {
  if (runningServer === undefined || shutdownStarted) {
    return;
  }

  event.preventDefault();
  shutdownStarted = true;
  void runningServer.close().finally(() => {
    runningServer = undefined;
    app.quit();
  });
});

app
  .whenReady()
  .then(createMainWindow)
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Erreur inconnue.";
    dialog.showErrorBox("Démarrage impossible", message);
    app.quit();
  });
