import type { CompetitionState, ServerMessage } from "@kcsl/shared";
import { create } from "zustand";

interface PublicConnectionState {
  connected: boolean;
  start: () => void;
  state: CompetitionState | null;
}

let socket: WebSocket | null = null;
let reconnectTimer: number | null = null;

export const usePublicConnection = create<PublicConnectionState>(
  (set, get) => ({
    connected: false,
    state: null,
    start: () => {
      if (
        socket?.readyState === WebSocket.OPEN ||
        socket?.readyState === WebSocket.CONNECTING
      )
        return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
      socket.addEventListener("open", () => {
        socket?.send(
          JSON.stringify({ type: "HELLO", protocolVersion: 1, role: "public" }),
        );
      });
      socket.addEventListener("message", (event) => {
        const message = JSON.parse(String(event.data)) as ServerMessage;
        if (message.type === "PING")
          socket?.send(JSON.stringify({ type: "PONG" }));
        if (message.type === "WELCOME")
          set({ connected: true, state: message.state });
        if (message.type === "STATE") set({ state: message.state });
        if (message.type === "RESET") set({ state: null });
      });
      socket.addEventListener("close", () => {
        socket = null;
        set({ connected: false });
        reconnectTimer ??= window.setTimeout(() => {
          reconnectTimer = null;
          get().start();
        }, 1_000);
      });
    },
  }),
);
