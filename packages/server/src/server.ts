import express, { type Express } from "express";
import {
  createServer as createHttpServer,
  type Server as HttpServer,
} from "node:http";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";

import type { ViteDevServer } from "vite";

export type FrontendMode = "development" | "static" | "test";

export interface StartServerOptions {
  endPort?: number;
  frontendDistPath?: string;
  frontendMode?: FrontendMode;
  frontendRootPath?: string;
  host?: string;
  startPort?: number;
}

export interface RunningServer {
  app: Express;
  close: () => Promise<void>;
  httpServer: HttpServer;
  origin: string;
  port: number;
}

const DEFAULT_START_PORT = 8420;
const DEFAULT_END_PORT = 8430;
const SURFACE_PATHS = [
  "/table",
  "/judge",
  "/j",
  "/president",
  "/public",
] as const;

function findLanIp(): string {
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === "IPv4" && !address.internal) {
        return address.address;
      }
    }
  }
  return "127.0.0.1";
}

function foundationHtml(): string {
  return `<!doctype html>
<html lang="fr">
  <head><meta charset="UTF-8"><title>Kata · Chorégraphie</title></head>
  <body><main><h1>Kata · Chorégraphie</h1><p>Serveur local prêt.</p></main></body>
</html>`;
}

async function listen(
  httpServer: HttpServer,
  port: number,
  host: string,
): Promise<void> {
  await new Promise<void>((resolveListen, rejectListen) => {
    const cleanup = (): void => {
      httpServer.off("error", handleError);
      httpServer.off("listening", handleListening);
    };
    const handleError = (error: Error): void => {
      cleanup();
      rejectListen(error);
    };
    const handleListening = (): void => {
      cleanup();
      resolveListen();
    };

    httpServer.once("error", handleError);
    httpServer.once("listening", handleListening);
    httpServer.listen(port, host);
  });
}

async function closeHttpServer(httpServer: HttpServer): Promise<void> {
  if (!httpServer.listening) {
    return;
  }
  await new Promise<void>((resolveClose, rejectClose) => {
    httpServer.close((error) => {
      if (error === undefined) {
        resolveClose();
      } else {
        rejectClose(error);
      }
    });
  });
}

export async function startServer(
  options: StartServerOptions = {},
): Promise<RunningServer> {
  const startPort = options.startPort ?? DEFAULT_START_PORT;
  const endPort = options.endPort ?? DEFAULT_END_PORT;
  const host = options.host ?? "0.0.0.0";
  const frontendMode = options.frontendMode ?? "static";
  const frontendDistPath =
    options.frontendDistPath ??
    resolve(process.cwd(), "packages/frontend/dist");
  const frontendRootPath =
    options.frontendRootPath ?? resolve(process.cwd(), "packages/frontend");

  const app = express();
  const httpServer = createHttpServer(app);
  let selectedPort = startPort;
  let viteServer: ViteDevServer | undefined;

  app.disable("x-powered-by");
  app.get("/", (_request, response) => response.redirect(302, "/table"));
  app.get("/api/health", (_request, response) => {
    response.status(200).json({
      competitionLoaded: false,
      connectedClients: 0,
      lanIp: findLanIp(),
      ok: true,
      port: selectedPort,
      revision: 0,
    });
  });

  if (frontendMode === "development") {
    const { createServer: createViteServer } = await import("vite");
    viteServer = await createViteServer({
      appType: "spa",
      root: frontendRootPath,
      server: {
        hmr: { server: httpServer },
        middlewareMode: true,
      },
    });
    app.use(viteServer.middlewares);
  } else if (frontendMode === "test") {
    for (const surfacePath of SURFACE_PATHS) {
      app.get(surfacePath, (_request, response) => {
        response.status(200).type("html").send(foundationHtml());
      });
    }
  } else {
    app.use(express.static(frontendDistPath, { index: false }));
    for (const surfacePath of SURFACE_PATHS) {
      app.get(surfacePath, (_request, response) => {
        response.sendFile(resolve(frontendDistPath, "index.html"));
      });
    }
  }

  for (
    let candidatePort = startPort;
    candidatePort <= endPort;
    candidatePort += 1
  ) {
    try {
      await listen(httpServer, candidatePort, host);
      selectedPort = candidatePort;
      return {
        app,
        close: async () => {
          await closeHttpServer(httpServer);
          await viteServer?.close();
        },
        httpServer,
        origin: `http://127.0.0.1:${candidatePort}`,
        port: candidatePort,
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE") {
        await viteServer?.close();
        throw error;
      }
    }
  }

  await viteServer?.close();
  throw new Error(`Aucun port disponible entre ${startPort} et ${endPort}.`);
}
