import type { Command, CompetitionState, ServerMessage } from "@kcsl/shared";
import { create } from "zustand";

interface TableConnectionState {
  accessCode: string | null;
  connected: boolean;
  error: string | null;
  lastSavedAt: number | null;
  send: (command: Command) => Promise<void>;
  start: () => void;
  state: CompetitionState | null;
}

let socket: WebSocket | null = null;
let reconnectTimer: number | null = null;
let lastPingAtMs = 0;
let watchdogTimer: number | null = null;
const outboxKey = "kcsl:table:outbox";
interface TableQueuedCommand {
  cmdId: string;
  cmd: Command;
  queuedAtMs: number;
  attempts: number;
}
const pending = new Map<
  string,
  { resolve: () => void; reject: (error: Error) => void }
>();

function readOutbox(): TableQueuedCommand[] {
  try {
    const value = JSON.parse(
      localStorage.getItem(outboxKey) ?? "[]",
    ) as unknown;
    if (!Array.isArray(value)) return [];
    return (value as TableQueuedCommand[]).sort(
      (left, right) => left.queuedAtMs - right.queuedAtMs,
    );
  } catch {
    return [];
  }
}

function writeOutbox(entries: TableQueuedCommand[]): void {
  localStorage.setItem(outboxKey, JSON.stringify(entries));
}

function flushOutbox(): void {
  if (socket?.readyState !== WebSocket.OPEN) return;
  const entries = readOutbox();
  for (const entry of entries) {
    entry.attempts += 1;
    socket.send(
      JSON.stringify({ type: "CMD", cmdId: entry.cmdId, cmd: entry.cmd }),
    );
  }
  writeOutbox(entries);
}

function removeFromOutbox(cmdId: string): void {
  writeOutbox(readOutbox().filter((entry) => entry.cmdId !== cmdId));
}

function startWatchdog(): void {
  lastPingAtMs = Date.now();
  if (watchdogTimer !== null) window.clearInterval(watchdogTimer);
  watchdogTimer = window.setInterval(() => {
    if (
      socket?.readyState === WebSocket.OPEN &&
      Date.now() - lastPingAtMs > 12_000
    )
      socket.close(4000, "SERVER_HEARTBEAT_TIMEOUT");
  }, 1_000);
}

function openSocket(
  set: (partial: Partial<TableConnectionState>) => void,
  get: () => TableConnectionState,
): void {
  if (
    socket?.readyState === WebSocket.OPEN ||
    socket?.readyState === WebSocket.CONNECTING
  ) {
    return;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
  socket.addEventListener("open", () => {
    startWatchdog();
    socket?.send(
      JSON.stringify({ type: "HELLO", protocolVersion: 1, role: "table" }),
    );
  });
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data)) as ServerMessage;
    if (message.type === "PING") {
      lastPingAtMs = Date.now();
      socket?.send(JSON.stringify({ type: "PONG" }));
    } else if (message.type === "WELCOME") {
      set({
        connected: true,
        error: null,
        state: message.state,
        accessCode: message.accessCode ?? null,
      });
      flushOutbox();
    } else if (message.type === "STATE") {
      set({ state: message.state });
    } else if (message.type === "RESET") {
      set({ state: null });
    } else if (message.type === "ACK") {
      removeFromOutbox(message.cmdId);
      pending.get(message.cmdId)?.resolve();
      pending.delete(message.cmdId);
      set({ lastSavedAt: Date.now(), error: null });
    } else if (message.type === "ERROR") {
      if (message.cmdId && message.code !== "PERSIST_FAILED") {
        removeFromOutbox(message.cmdId);
        pending.get(message.cmdId)?.reject(new Error(message.message));
        pending.delete(message.cmdId);
      }
      if (message.code === "PERSIST_FAILED") socket?.close();
      set({ error: message.message });
    }
  });
  socket.addEventListener("close", () => {
    if (watchdogTimer !== null) window.clearInterval(watchdogTimer);
    watchdogTimer = null;
    set({ connected: false });
    socket = null;
    reconnectTimer ??= window.setTimeout(() => {
      reconnectTimer = null;
      openSocket(set, get);
    }, 1_000);
  });
}

export const useTableConnection = create<TableConnectionState>((set, get) => ({
  accessCode: null,
  connected: false,
  error: null,
  lastSavedAt: null,
  state: null,
  start: () => openSocket(set, get),
  send: async (command) => {
    const entries = readOutbox();
    if (entries.length >= 500)
      throw new Error(
        "500 actions attendent déjà une synchronisation. Rétablissez la connexion avant de continuer.",
      );
    const cmdId = crypto.randomUUID();
    entries.push({ cmdId, cmd: command, queuedAtMs: Date.now(), attempts: 0 });
    writeOutbox(entries);
    await new Promise<void>((resolve, reject) => {
      pending.set(cmdId, { resolve, reject });
      flushOutbox();
    });
  },
}));
