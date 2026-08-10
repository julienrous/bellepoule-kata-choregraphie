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
const pending = new Map<
  string,
  { resolve: () => void; reject: (error: Error) => void }
>();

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
    socket?.send(
      JSON.stringify({ type: "HELLO", protocolVersion: 1, role: "table" }),
    );
  });
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data)) as ServerMessage;
    if (message.type === "PING") {
      socket?.send(JSON.stringify({ type: "PONG" }));
    } else if (message.type === "WELCOME") {
      set({
        connected: true,
        error: null,
        state: message.state,
        accessCode: message.accessCode ?? null,
      });
    } else if (message.type === "STATE") {
      set({ state: message.state });
    } else if (message.type === "RESET") {
      set({ state: null });
    } else if (message.type === "ACK") {
      pending.get(message.cmdId)?.resolve();
      pending.delete(message.cmdId);
      set({ lastSavedAt: Date.now(), error: null });
    } else if (message.type === "ERROR") {
      if (message.cmdId) {
        pending.get(message.cmdId)?.reject(new Error(message.message));
        pending.delete(message.cmdId);
      }
      set({ error: message.message });
    }
  });
  socket.addEventListener("close", () => {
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
    if (socket?.readyState !== WebSocket.OPEN) {
      throw new Error("Le serveur est momentanément indisponible.");
    }
    const cmdId = crypto.randomUUID();
    await new Promise<void>((resolve, reject) => {
      pending.set(cmdId, { resolve, reject });
      socket?.send(JSON.stringify({ type: "CMD", cmdId, cmd: command }));
      window.setTimeout(() => {
        if (!pending.has(cmdId)) return;
        pending.delete(cmdId);
        reject(new Error("Le serveur n’a pas confirmé l’action."));
      }, 8_000);
    });
  },
}));
