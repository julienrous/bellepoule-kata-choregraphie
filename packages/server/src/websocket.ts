import {
  PROTOCOL_VERSION,
  type ClientMessage,
  type Role,
  type ServerMessage,
  type SlotId,
} from "@kcsl/shared";
import type { IncomingMessage, Server as HttpServer } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";

import { CommandError } from "./store.js";
import type { ApplicationStore } from "./store.js";

interface ConnectionContext {
  authenticated: boolean;
  role: Role | null;
  slotId: SlotId | null;
  token: string | null;
}

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === WebSocket.OPEN)
    socket.send(JSON.stringify(message));
}

function errorMessage(error: unknown, cmdId?: string): ServerMessage {
  if (error instanceof CommandError) {
    return {
      type: "ERROR",
      ...(cmdId === undefined ? {} : { cmdId }),
      code: error.code,
      message: error.message,
    };
  }
  if (error instanceof Error) {
    return {
      type: "ERROR",
      ...(cmdId === undefined ? {} : { cmdId }),
      code: "PERSIST_FAILED",
      message: "L’enregistrement de l’action a échoué. Réessayez.",
    };
  }
  return {
    type: "ERROR",
    ...(cmdId === undefined ? {} : { cmdId }),
    code: "MALFORMED_MESSAGE",
    message: "Le message reçu est invalide.",
  };
}

export function attachWebSocketServer(
  httpServer: HttpServer,
  store: ApplicationStore,
): { close: () => Promise<void>; connectedClients: () => number } {
  const server = new WebSocketServer({ noServer: true });
  const contexts = new Map<WebSocket, ConnectionContext>();
  const upgradeListener = (
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): void => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    if (pathname !== "/ws") return;
    server.handleUpgrade(request, socket, head, (webSocket) => {
      server.emit("connection", webSocket, request);
    });
  };
  httpServer.on("upgrade", upgradeListener);

  const broadcast = (): void => {
    const message: ServerMessage = store.state
      ? {
          type: "STATE",
          revision: store.state.revision,
          state: store.state,
        }
      : { type: "RESET", revision: 0 };
    for (const socket of server.clients) send(socket, message);
  };

  server.on("connection", (socket, request) => {
    const context: ConnectionContext = {
      authenticated: false,
      role: null,
      slotId: null,
      token: null,
    };
    contexts.set(socket, context);

    socket.on("message", (raw) => {
      void (async () => {
        let message: ClientMessage;
        try {
          message = JSON.parse(raw.toString()) as ClientMessage;
        } catch {
          send(socket, errorMessage(new Error("invalid")));
          return;
        }

        if (message.type === "HELLO") {
          if (message.protocolVersion !== PROTOCOL_VERSION) {
            send(socket, {
              type: "ERROR",
              code: "PROTOCOL_VERSION_MISMATCH",
              message:
                "Cette version de l’application n’est pas compatible avec le serveur.",
            });
            return;
          }
          const remoteAddress = request.socket.remoteAddress;
          if (
            message.role === "table" &&
            remoteAddress !== "127.0.0.1" &&
            remoteAddress !== "::1" &&
            remoteAddress?.startsWith("::ffff:127.") !== true
          ) {
            send(socket, {
              type: "ERROR",
              code: "ROLE_FORBIDDEN",
              message:
                "La table de marque est accessible uniquement depuis le PC serveur.",
            });
            return;
          }
          let token = message.token;
          let binding = token ? store.tokens.get(token) : undefined;
          if (token && !binding) {
            send(socket, {
              type: "ERROR",
              code: "INVALID_TOKEN",
              message: "La session de cette tablette n’est plus valide.",
            });
            return;
          }
          if (binding && binding.role !== message.role) {
            send(socket, {
              type: "ERROR",
              code: "INVALID_TOKEN",
              message:
                "La session de cette tablette ne correspond pas à ce rôle.",
            });
            return;
          }
          if (
            (message.role === "judge" || message.role === "president") &&
            !binding
          ) {
            if (message.accessCode !== store.accessCode) {
              send(socket, {
                type: "ERROR",
                code: "INVALID_ACCESS_CODE",
                message: "Le code d’accès est incorrect.",
              });
              return;
            }
          }
          if (!binding) {
            token = await store.createToken(message.role);
            binding = store.tokens.get(token)!;
          }
          context.authenticated = true;
          context.role = message.role;
          context.slotId = binding.slotId;
          context.token = token!;
          send(socket, {
            type: "WELCOME",
            protocolVersion: PROTOCOL_VERSION,
            token: token!,
            role: message.role,
            slotId: context.slotId,
            revision: store.state?.revision ?? 0,
            state: store.state,
            serverTimeMs: Date.now(),
            ...(message.role === "table"
              ? { accessCode: store.accessCode }
              : {}),
          });
          if (context.slotId && store.state) {
            const slot = store.state.slots.find(
              ({ slotId }) => slotId === context.slotId,
            );
            if (slot) {
              slot.connected = true;
              slot.lastSeenMs = Date.now();
              broadcast();
            }
          }
          return;
        }

        if (!context.authenticated || context.role === null) {
          send(socket, {
            type: "ERROR",
            code: "NOT_AUTHENTICATED",
            message: "La connexion n’est pas authentifiée.",
          });
          return;
        }
        if (message.type === "PONG") return;
        if (message.type === "RESYNC") {
          if (store.state) broadcast();
          return;
        }
        if (
          message.type !== "CMD" ||
          !message.cmd ||
          typeof message.cmdId !== "string"
        ) {
          send(socket, errorMessage(new Error("invalid")));
          return;
        }
        if (store.processedCommandIds.has(message.cmdId)) {
          send(socket, {
            type: "ACK",
            cmdId: message.cmdId,
            revision: store.state?.revision ?? 0,
          });
          return;
        }

        try {
          const claimedSlot =
            message.cmd.kind === "CLAIM_SLOT" ? message.cmd.slotId : null;
          const freedSlot =
            message.cmd.kind === "FREE_SLOT" ? message.cmd.slotId : null;
          const revoked =
            (message.cmd.kind === "CLAIM_SLOT" && message.cmd.force) ||
            message.cmd.kind === "FREE_SLOT"
              ? [...contexts.entries()].filter(
                  ([otherSocket, other]) =>
                    otherSocket !== socket &&
                    other.slotId === (claimedSlot ?? freedSlot),
                )
              : [];
          const state = await store.apply(message.cmd, {
            cmdId: message.cmdId,
            role: context.role,
            slotId: context.slotId,
          });
          if (message.cmd.kind === "CLAIM_SLOT" && context.token) {
            if (message.cmd.force) {
              const tokensToDelete: string[] = [];
              for (const [otherSocket, other] of revoked) {
                if (other.token) tokensToDelete.push(other.token);
                send(otherSocket, {
                  type: "ERROR",
                  code: "SLOT_REVOKED",
                  message: "Cette place a été reprise sur une autre tablette.",
                });
                otherSocket.close(4001, "SLOT_REVOKED");
              }
              for (const [existingToken, existingBinding] of store.tokens) {
                if (
                  existingToken !== context.token &&
                  existingBinding.slotId === message.cmd.slotId
                )
                  tokensToDelete.push(existingToken);
              }
              await store.deleteTokens(tokensToDelete);
            }
            context.slotId = message.cmd.slotId;
            await store.bindToken(context.token, {
              role: context.role,
              slotId: message.cmd.slotId,
            });
          }
          send(socket, {
            type: "ACK",
            cmdId: message.cmdId,
            revision: state?.revision ?? 0,
          });
          if (message.cmd.kind === "FREE_SLOT") {
            const tokensToDelete = [...store.tokens.entries()]
              .filter(([, binding]) => binding.slotId === freedSlot)
              .map(([token]) => token);
            await store.deleteTokens(tokensToDelete);
            for (const [otherSocket] of revoked) {
              send(otherSocket, {
                type: "ERROR",
                code: "SLOT_REVOKED",
                message: "Cette place a été libérée par la table de marque.",
              });
              otherSocket.close(4001, "SLOT_REVOKED");
            }
          }
          if (message.cmd.kind === "REGENERATE_ACCESS_CODE") {
            for (const [tableSocket, tableContext] of contexts) {
              if (tableContext.role !== "table" || !tableContext.token)
                continue;
              send(tableSocket, {
                type: "WELCOME",
                protocolVersion: PROTOCOL_VERSION,
                token: tableContext.token,
                role: "table",
                slotId: null,
                revision: store.state?.revision ?? 0,
                state: store.state,
                serverTimeMs: Date.now(),
                accessCode: store.accessCode,
              });
            }
          } else {
            broadcast();
          }
        } catch (error) {
          send(socket, errorMessage(error, message.cmdId));
        }
      })();
    });

    socket.on("close", () => {
      const closed = contexts.get(socket);
      contexts.delete(socket);
      const slotStillConnected = closed?.slotId
        ? [...contexts.values()].some(
            (candidate) => candidate.slotId === closed.slotId,
          )
        : false;
      if (closed?.slotId && store.state && !slotStillConnected) {
        const slot = store.state.slots.find(
          ({ slotId }) => slotId === closed.slotId,
        );
        if (slot) {
          slot.connected = false;
          slot.lastSeenMs = Date.now();
          broadcast();
        }
      }
    });
  });

  const heartbeat = setInterval(() => {
    const message: ServerMessage = { type: "PING", serverTimeMs: Date.now() };
    for (const socket of server.clients) send(socket, message);
  }, 5_000);

  return {
    connectedClients: () => server.clients.size,
    close: async () => {
      clearInterval(heartbeat);
      httpServer.off("upgrade", upgradeListener);
      for (const socket of server.clients) socket.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
