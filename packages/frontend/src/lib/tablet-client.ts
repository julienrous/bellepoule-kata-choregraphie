import type {
  Command,
  CompetitionState,
  ErrorCode,
  Role,
  ServerMessage,
} from "@kcsl/shared";
import { create } from "zustand";

interface QueuedCommand {
  cmdId: string;
  cmd: Command;
  queuedAtMs: number;
  attempts: number;
}

interface TabletConnectionState {
  authenticated: boolean;
  connected: boolean;
  error: string | null;
  errorCode: ErrorCode | null;
  outbox: QueuedCommand[];
  reconnected: boolean;
  role: "judge" | "president";
  send: (command: Command) => Promise<void>;
  slotId: string | null;
  start: (accessCode?: string) => void;
  state: CompetitionState | null;
}

let socket: WebSocket | null = null;
let reconnectTimer: number | null = null;
let reconnectDelay = 500;
let activeAccessCode = "";
let activeRole: "judge" | "president" = "judge";
let listenersInstalled = false;
let lastPingAtMs = 0;
let watchdogTimer: number | null = null;
const pending = new Map<
  string,
  { resolve: () => void; reject: (error: Error) => void }
>();

function tokenKey(role: string): string {
  return `kcsl:${role}:token`;
}

function outboxKey(role: string): string {
  return `kcsl:${role}:outbox`;
}

function readOutbox(role: string): QueuedCommand[] {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(outboxKey(role)) ?? "[]",
    ) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as Array<Partial<QueuedCommand>>)
      .filter(
        (
          entry,
        ): entry is Partial<QueuedCommand> & { cmdId: string; cmd: Command } =>
          typeof entry.cmdId === "string" && entry.cmd !== undefined,
      )
      .map((entry, index) => ({
        cmdId: entry.cmdId,
        cmd: entry.cmd,
        queuedAtMs: entry.queuedAtMs ?? Date.now() + index,
        attempts: entry.attempts ?? 0,
      }))
      .sort((left, right) => left.queuedAtMs - right.queuedAtMs);
  } catch {
    return [];
  }
}

function persistOutbox(role: string, outbox: QueuedCommand[]): void {
  localStorage.setItem(outboxKey(role), JSON.stringify(outbox));
}

function flush(outbox: QueuedCommand[]): void {
  if (socket?.readyState !== WebSocket.OPEN) return;
  const ordered = [...outbox].sort(
    (left, right) => left.queuedAtMs - right.queuedAtMs,
  );
  for (const command of ordered) {
    command.attempts += 1;
    socket.send(
      JSON.stringify({ type: "CMD", cmdId: command.cmdId, cmd: command.cmd }),
    );
  }
  persistOutbox(activeRole, ordered);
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

function scheduleReconnect(
  set: (partial: Partial<TabletConnectionState>) => void,
  get: () => TabletConnectionState,
): void {
  if (reconnectTimer !== null) return;
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null;
    openSocket(set, get);
  }, reconnectDelay);
  reconnectDelay = Math.min(reconnectDelay * 2, 8_000);
}

function openSocket(
  set: (partial: Partial<TabletConnectionState>) => void,
  get: () => TabletConnectionState,
): void {
  if (!navigator.onLine) return;
  if (
    socket?.readyState === WebSocket.OPEN ||
    socket?.readyState === WebSocket.CONNECTING
  )
    return;
  const token = localStorage.getItem(tokenKey(activeRole)) ?? undefined;
  if (!token && !activeAccessCode) return;
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
  socket.addEventListener("open", () => {
    startWatchdog();
    socket?.send(
      JSON.stringify({
        type: "HELLO",
        protocolVersion: 1,
        role: activeRole as Role,
        ...(token ? { token } : { accessCode: activeAccessCode }),
      }),
    );
  });
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data)) as ServerMessage;
    if (message.type === "PING") {
      lastPingAtMs = Date.now();
      socket?.send(JSON.stringify({ type: "PONG" }));
      return;
    }
    if (message.type === "WELCOME") {
      const wasDisconnected = !get().connected && get().authenticated;
      localStorage.setItem(tokenKey(activeRole), message.token);
      reconnectDelay = 500;
      set({
        authenticated: true,
        connected: true,
        error: null,
        errorCode: null,
        reconnected: wasDisconnected,
        slotId: message.slotId,
        state: message.state,
      });
      flush(get().outbox);
      if (wasDisconnected)
        window.setTimeout(() => set({ reconnected: false }), 3_000);
      return;
    }
    if (message.type === "STATE") {
      set({ state: message.state });
      return;
    }
    if (message.type === "RESET") {
      set({ state: null });
      return;
    }
    if (message.type === "ACK") {
      const acknowledged = get().outbox.find(
        ({ cmdId }) => cmdId === message.cmdId,
      );
      const remaining = get().outbox.filter(
        ({ cmdId }) => cmdId !== message.cmdId,
      );
      persistOutbox(activeRole, remaining);
      set({
        outbox: remaining,
        error: null,
        errorCode: null,
        ...(acknowledged?.cmd.kind === "CLAIM_SLOT"
          ? { slotId: acknowledged.cmd.slotId }
          : {}),
      });
      pending.get(message.cmdId)?.resolve();
      pending.delete(message.cmdId);
      return;
    }
    if (message.type === "ERROR") {
      if (message.cmdId && message.code !== "PERSIST_FAILED") {
        const remaining = get().outbox.filter(
          ({ cmdId }) => cmdId !== message.cmdId,
        );
        persistOutbox(activeRole, remaining);
        set({ outbox: remaining });
        if (message.code === "VOTE_NOT_OPEN")
          pending.get(message.cmdId)?.resolve();
        else pending.get(message.cmdId)?.reject(new Error(message.message));
        pending.delete(message.cmdId);
      }
      if (message.cmdId && message.code === "PERSIST_FAILED") {
        socket?.close();
      }
      if (message.code === "VOTE_NOT_OPEN") {
        set({ error: null, errorCode: null });
        return;
      }
      if (message.code === "INVALID_TOKEN" || message.code === "SLOT_REVOKED") {
        localStorage.removeItem(tokenKey(activeRole));
        persistOutbox(activeRole, []);
        set({
          authenticated: false,
          connected: false,
          outbox: [],
          slotId: null,
        });
        socket?.close();
      }
      set({ error: message.message, errorCode: message.code });
    }
  });
  socket.addEventListener("close", () => {
    if (watchdogTimer !== null) window.clearInterval(watchdogTimer);
    watchdogTimer = null;
    socket = null;
    set({ connected: false });
    if (get().authenticated || localStorage.getItem(tokenKey(activeRole)))
      scheduleReconnect(set, get);
  });
}

function installReconnectListeners(
  set: (partial: Partial<TabletConnectionState>) => void,
  get: () => TabletConnectionState,
): void {
  if (listenersInstalled) return;
  listenersInstalled = true;
  const reconnect = (): void => {
    if (document.visibilityState === "visible") openSocket(set, get);
  };
  window.addEventListener("offline", () => {
    set({ connected: false });
    socket?.close();
  });
  window.addEventListener("online", reconnect);
  window.addEventListener("pageshow", reconnect);
  document.addEventListener("visibilitychange", reconnect);
}

export const useTabletConnection = create<TabletConnectionState>(
  (set, get) => ({
    authenticated: false,
    connected: false,
    error: null,
    errorCode: null,
    outbox: [],
    reconnected: false,
    role: "judge",
    slotId: null,
    state: null,
    start: (accessCode) => {
      activeRole =
        window.location.pathname === "/president" ? "president" : "judge";
      activeAccessCode = accessCode?.trim().toUpperCase() ?? activeAccessCode;
      const outbox = readOutbox(activeRole);
      set({ role: activeRole, outbox, error: null, errorCode: null });
      installReconnectListeners(set, get);
      openSocket(set, get);
    },
    send: async (command) => {
      if (get().outbox.length >= 500) {
        const message =
          "500 saisies attendent déjà une synchronisation. Reconnectez la tablette avant de continuer.";
        set({ error: message });
        throw new Error(message);
      }
      const cmdId = crypto.randomUUID();
      const queued = {
        cmdId,
        cmd: command,
        queuedAtMs: Date.now(),
        attempts: 0,
      };
      const outbox = [...get().outbox, queued];
      persistOutbox(activeRole, outbox);
      set({ outbox });
      const completion = new Promise<void>((resolve, reject) => {
        pending.set(cmdId, { resolve, reject });
      });
      flush([queued]);
      return completion;
    },
  }),
);
