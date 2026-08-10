import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { randomUUID } from "node:crypto";
import {
  createServer as createHttpServer,
  type Server as HttpServer,
} from "node:http";
import { networkInterfaces } from "node:os";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { rm } from "node:fs/promises";

import type { ViteDevServer } from "vite";
import type { RulesProfile } from "@kcsl/shared";
import QRCode from "qrcode";

import { ApplicationStore, CommandError } from "./store.js";
import { attachWebSocketServer } from "./websocket.js";
import {
  createCompetitorPdf,
  createFffExport,
  createNationalJson,
  createRankingPdf,
  createScoreSheetsPdf,
  createXlsxExport,
  createXmlFfeExport,
} from "./exports.js";

export type FrontendMode = "development" | "static" | "test";

export interface StartServerOptions {
  dataDirectory?: string;
  endPort?: number;
  frontendDistPath?: string;
  frontendMode?: FrontendMode;
  frontendRootPath?: string;
  host?: string;
  lanIp?: string;
  pingIntervalMs?: number;
  presenceTimeoutMs?: number;
  selfTestTimeoutMs?: number;
  startPort?: number;
}

export interface RunningServer {
  app: Express;
  close: () => Promise<void>;
  httpServer: HttpServer;
  origin: string;
  port: number;
  store: ApplicationStore;
}

const DEFAULT_START_PORT = 8420;
const DEFAULT_END_PORT = 8430;
const SURFACE_PATHS = [
  "/table",
  "/judge",
  "/j",
  "/president",
  "/public",
  "/help/network",
] as const;

function isLoopbackAddress(address: string | undefined): boolean {
  return (
    address === "127.0.0.1" ||
    address === "::1" ||
    address?.startsWith("::ffff:127.") === true
  );
}

function requireLoopback(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  if (!isLoopbackAddress(request.socket.remoteAddress)) {
    response
      .status(403)
      .json({ error: "Cette action est réservée au PC de la table." });
    return;
  }
  next();
}

function stringParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

interface LanAddress {
  address: string;
  cidr: string | null;
  family: string;
  internal: boolean;
  mac: string;
}

function lanAddressScore(interfaceName: string, address: LanAddress): number {
  const octets = address.address.split(".").map(Number);
  let score = 0;
  if (octets[0] === 192 && octets[1] === 168) score += 130;
  else if (octets[0] === 10) score += 120;
  else if (
    octets[0] === 172 &&
    octets[1] !== undefined &&
    octets[1] >= 16 &&
    octets[1] <= 31
  )
    score += 110;
  else if (
    octets[0] === 100 &&
    octets[1] !== undefined &&
    octets[1] >= 64 &&
    octets[1] <= 127
  )
    score -= 40;

  if (
    /tailscale|zerotier|vethernet|hyper-v|wsl|docker|vmware|virtualbox/iu.test(
      interfaceName,
    )
  )
    score -= 200;
  if (address.cidr?.endsWith("/32")) score -= 40;
  if (address.mac === "00:00:00:00:00:00") score -= 20;
  return score;
}

export function selectLanIp(
  interfaces: Readonly<
    Record<string, readonly LanAddress[] | null | undefined>
  >,
): string {
  const candidates = Object.entries(interfaces).flatMap(
    ([interfaceName, addresses]) =>
      (addresses ?? [])
        .filter((address) => address.family === "IPv4" && !address.internal)
        .map((address) => ({
          address: address.address,
          score: lanAddressScore(interfaceName, address),
        })),
  );
  candidates.sort((left, right) => right.score - left.score);
  return candidates[0]?.address ?? "127.0.0.1";
}

function findLanIp(): string {
  return selectLanIp(networkInterfaces());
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
  const lanIp = options.lanIp ?? findLanIp();
  const selfTestTimeoutMs = options.selfTestTimeoutMs ?? 2_000;
  const frontendDistPath =
    options.frontendDistPath ??
    resolve(process.cwd(), "packages/frontend/dist");
  const frontendRootPath =
    options.frontendRootPath ?? resolve(process.cwd(), "packages/frontend");
  const ephemeralData =
    options.dataDirectory === undefined &&
    process.env.KCSL_DATA_DIR === undefined &&
    frontendMode === "test";
  const dataDirectory =
    options.dataDirectory ??
    process.env.KCSL_DATA_DIR ??
    (ephemeralData
      ? resolve(tmpdir(), `kcsl-test-${randomUUID()}`)
      : resolve(process.cwd(), ".kcsl-data"));

  const app = express();
  const httpServer = createHttpServer(app);
  const store = new ApplicationStore(dataDirectory);
  await store.initialize();
  let selectedPort = startPort;
  let viteServer: ViteDevServer | undefined;
  let socketServer: ReturnType<typeof attachWebSocketServer> | undefined;

  app.disable("x-powered-by");
  app.use(express.json({ limit: "2mb" }));
  app.get("/", (_request, response) => response.redirect(302, "/table"));
  app.get("/api/health", async (request, response) => {
    const health = {
      competitionLoaded: store.state !== null,
      connectedClients: socketServer?.connectedClients() ?? 0,
      lanIp,
      ok: true,
      port: selectedPort,
      revision: store.state?.revision ?? 0,
    };
    if (request.query["selftest"] !== "1") {
      response.status(200).json(health);
      return;
    }
    const testedUrl = `http://${lanIp}:${selectedPort}/api/health`;
    try {
      const selfResponse = await fetch(testedUrl, {
        signal: AbortSignal.timeout(selfTestTimeoutMs),
      });
      const body = (await selfResponse.json()) as { ok?: boolean };
      if (!selfResponse.ok || body.ok !== true) {
        throw new Error(`Réponse HTTP ${selfResponse.status}`);
      }
      response.status(200).json({
        ...health,
        selfTest: { reachable: true, testedUrl },
      });
    } catch (error) {
      response.status(200).json({
        ...health,
        selfTest: {
          reachable: false,
          testedUrl,
          error:
            error instanceof Error
              ? error.message
              : "Le poste ne répond pas sur son adresse réseau.",
        },
      });
    }
  });
  app.get("/api/competitions", requireLoopback, async (_request, response) => {
    response.status(200).json(await store.competitions());
  });
  app.get("/api/audit", requireLoopback, async (_request, response) => {
    if (!store.state) {
      response.status(409).json({ error: "Aucune compétition n’est chargée." });
      return;
    }
    response.status(200).json(await store.auditEvents());
  });
  app.get("/api/qr", requireLoopback, async (request, response, next) => {
    const url = `http://${lanIp}:${selectedPort}/j?code=${store.accessCode}`;
    if (request.query["format"] === "json") {
      response
        .status(200)
        .json({ url, lanIp, port: selectedPort, accessCode: store.accessCode });
      return;
    }
    try {
      const png = await QRCode.toBuffer(url, {
        errorCorrectionLevel: "M",
        margin: 3,
        type: "png",
        width: 960,
      });
      response
        .status(200)
        .type("image/png")
        .set("Cache-Control", "no-store")
        .send(png);
    } catch (error) {
      next(error);
    }
  });
  app.get("/api/profiles", (_request, response) => {
    response.status(200).json(
      [...store.profiles.values()].map(({ profile }) => ({
        id: profile.id,
        name: profile.name,
        mode: profile.mode,
        season: profile.season,
        version: profile.revision,
        builtin: profile.builtin,
      })),
    );
  });
  app.get("/api/profiles/:id", (request, response) => {
    const profile = store.profiles.get(request.params["id"] ?? "")?.profile;
    if (!profile)
      response.status(404).json({ error: "Ce profil est introuvable." });
    else response.status(200).json(profile);
  });
  app.post("/api/profiles", requireLoopback, async (request, response) => {
    try {
      const incoming = request.body as RulesProfile;
      const profile = {
        ...incoming,
        id: store.profiles.has(incoming.id) ? randomUUID() : incoming.id,
        name: store.profiles.has(incoming.id)
          ? `${incoming.name} (import)`
          : incoming.name,
        builtin: false,
      };
      await store.saveProfile(profile);
      response.status(201).json({ id: profile.id });
    } catch (error) {
      response.status(400).json({
        error: error instanceof Error ? error.message : "Profil invalide.",
      });
    }
  });
  app.put("/api/profiles/:id", requireLoopback, async (request, response) => {
    const id = stringParam(request.params["id"]);
    const existing = store.profiles.get(id)?.profile;
    if (!existing) {
      response.status(404).json({ error: "Ce profil est introuvable." });
      return;
    }
    if (existing.builtin) {
      response
        .status(403)
        .json({ error: "Dupliquez ce profil officiel avant de le modifier." });
      return;
    }
    try {
      await store.saveProfile({
        ...(request.body as RulesProfile),
        id,
        builtin: false,
        revision: existing.revision + 1,
      });
      response.status(200).json({ id });
    } catch (error) {
      response.status(400).json({
        error: error instanceof Error ? error.message : "Profil invalide.",
      });
    }
  });
  app.delete(
    "/api/profiles/:id",
    requireLoopback,
    async (request, response) => {
      try {
        await store.deleteProfile(stringParam(request.params["id"]));
        response.status(204).send();
      } catch (error) {
        const status =
          error instanceof CommandError && error.code === "ROLE_FORBIDDEN"
            ? 403
            : 404;
        response.status(status).json({
          error: error instanceof Error ? error.message : "Profil introuvable.",
        });
      }
    },
  );
  app.post(
    "/api/profiles/:id/duplicate",
    requireLoopback,
    async (request, response) => {
      try {
        const profile = await store.duplicateProfile(
          stringParam(request.params["id"]),
        );
        response.status(201).json({ id: profile.id });
      } catch (error) {
        response.status(404).json({
          error: error instanceof Error ? error.message : "Profil introuvable.",
        });
      }
    },
  );

  const requireExportState = (response: Response) => {
    if (store.state) return store.state;
    response.status(409).json({ error: "Aucune compétition n’est chargée." });
    return null;
  };
  app.get("/api/export/fff", (request, response) => {
    const state = requireExportState(response);
    if (!state) return;
    const encoding = request.query["encoding"];
    if (encoding !== "win" && encoding !== "utf8") {
      response.status(400).json({ error: "Encodage .fff inconnu." });
      return;
    }
    response
      .status(200)
      .type(encoding === "win" ? "text/plain" : "text/plain; charset=utf-8")
      .set(
        "Content-Disposition",
        `attachment; filename="classement-${encoding}.fff"`,
      )
      .send(createFffExport(state, encoding));
  });
  app.get("/api/export/xml-ffe", (_request, response) => {
    const state = requireExportState(response);
    if (!state) return;
    response
      .status(200)
      .type("application/xml")
      .set("Content-Disposition", 'attachment; filename="classement-ffe.xml"')
      .send(createXmlFfeExport(state));
  });
  app.get("/api/export/xlsx", async (_request, response, next) => {
    const state = requireExportState(response);
    if (!state) return;
    try {
      response
        .status(200)
        .type(
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        .set("Content-Disposition", 'attachment; filename="classement.xlsx"')
        .send(await createXlsxExport(state));
    } catch (error) {
      next(error);
    }
  });
  app.get("/api/export/pdf/ranking", (_request, response) => {
    const state = requireExportState(response);
    if (!state) return;
    response
      .status(200)
      .type("application/pdf")
      .set("Content-Disposition", 'attachment; filename="classement.pdf"')
      .send(createRankingPdf(state));
  });
  app.get("/api/export/pdf/score-sheets", (_request, response) => {
    const state = requireExportState(response);
    if (!state) return;
    response
      .status(200)
      .type("application/pdf")
      .set(
        "Content-Disposition",
        'attachment; filename="feuilles-notation.pdf"',
      )
      .send(createScoreSheetsPdf(state));
  });
  app.get("/api/export/pdf/competitor/:id", (request, response) => {
    const state = requireExportState(response);
    if (!state) return;
    const pdf = createCompetitorPdf(state, stringParam(request.params["id"]));
    if (!pdf) {
      response.status(404).json({ error: "Ce participant est introuvable." });
      return;
    }
    response
      .status(200)
      .type("application/pdf")
      .set(
        "Content-Disposition",
        'attachment; filename="fiche-competiteur.pdf"',
      )
      .send(pdf);
  });
  app.get("/api/export/pdf/:document", (_request, response) => {
    response.status(404).json({ error: "Ce document PDF n’existe pas." });
  });
  app.get("/api/export/json-national", (_request, response) => {
    const state = requireExportState(response);
    if (!state) return;
    response
      .status(200)
      .type("application/json")
      .set(
        "Content-Disposition",
        'attachment; filename="classement-national.classement.json"',
      )
      .send(JSON.stringify(createNationalJson(state), null, 2));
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
      socketServer = attachWebSocketServer(
        httpServer,
        store,
        process.env.NODE_ENV === "test"
          ? {
              ...(options.pingIntervalMs === undefined
                ? {}
                : { pingIntervalMs: options.pingIntervalMs }),
              ...(options.presenceTimeoutMs === undefined
                ? {}
                : { presenceTimeoutMs: options.presenceTimeoutMs }),
            }
          : {},
      );
      return {
        app,
        close: async () => {
          await socketServer?.close();
          await closeHttpServer(httpServer);
          await viteServer?.close();
          if (ephemeralData)
            await rm(dataDirectory, { force: true, recursive: true });
        },
        httpServer,
        origin: `http://127.0.0.1:${candidatePort}`,
        port: candidatePort,
        store,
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
