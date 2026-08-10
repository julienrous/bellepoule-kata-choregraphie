import type {
  ClientMessage,
  Command,
  ErrorCode,
  Role,
  ServerMessage,
} from "@kcsl/shared";
import { WebSocket } from "ws";

export class SimClient {
  public readonly messages: ServerMessage[] = [];
  public token: string | null = null;
  private cursor = 0;

  private constructor(public readonly socket: WebSocket) {
    socket.on("message", (raw) => {
      const message = JSON.parse(raw.toString()) as ServerMessage;
      this.messages.push(message);
      if (message.type === "WELCOME") this.token = message.token;
      if (message.type === "PING") this.send({ type: "PONG" });
    });
  }

  public static async connect(origin: string): Promise<SimClient> {
    const socket = new WebSocket(origin.replace("http", "ws") + "/ws");
    const client = new SimClient(socket);
    await new Promise<void>((resolveOpen, rejectOpen) => {
      socket.once("open", resolveOpen);
      socket.once("error", rejectOpen);
    });
    return client;
  }

  public send(message: ClientMessage): void {
    this.socket.send(JSON.stringify(message));
  }

  public async hello(
    role: Role,
    credentials: { accessCode?: string; token?: string } = {},
  ): Promise<Extract<ServerMessage, { type: "WELCOME" }>> {
    this.send({
      type: "HELLO",
      protocolVersion: 1,
      role,
      ...credentials,
    });
    return this.next(
      (message): message is Extract<ServerMessage, { type: "WELCOME" }> =>
        message.type === "WELCOME",
    );
  }

  public async command(
    cmd: Command,
    cmdId: string,
  ): Promise<
    | Extract<ServerMessage, { type: "ACK" }>
    | Extract<ServerMessage, { type: "ERROR" }>
  > {
    this.send({ type: "CMD", cmdId, cmd });
    return this.next(
      (
        message,
      ): message is
        | Extract<ServerMessage, { type: "ACK" }>
        | Extract<ServerMessage, { type: "ERROR" }> =>
        (message.type === "ACK" || message.type === "ERROR") &&
        message.cmdId === cmdId,
    );
  }

  public async error(
    code: ErrorCode,
  ): Promise<Extract<ServerMessage, { type: "ERROR" }>> {
    return this.next(
      (message): message is Extract<ServerMessage, { type: "ERROR" }> =>
        message.type === "ERROR" && message.code === code,
    );
  }

  public async state(
    predicate: (
      state: Extract<ServerMessage, { type: "STATE" }>["state"],
    ) => boolean = () => true,
  ): Promise<Extract<ServerMessage, { type: "STATE" }>> {
    return this.next(
      (message): message is Extract<ServerMessage, { type: "STATE" }> =>
        message.type === "STATE" && predicate(message.state),
    );
  }

  public terminate(): void {
    this.socket.terminate();
  }

  public close(): void {
    this.socket.close();
  }

  private async next<Selected extends ServerMessage>(
    predicate: (message: ServerMessage) => message is Selected,
  ): Promise<Selected> {
    const deadline = Date.now() + 2_000;
    while (Date.now() < deadline) {
      for (; this.cursor < this.messages.length; this.cursor += 1) {
        const message = this.messages[this.cursor]!;
        if (predicate(message)) {
          this.cursor += 1;
          return message;
        }
      }
      await new Promise((resolveWait) => setTimeout(resolveWait, 5));
    }
    throw new Error("Le client simulé n'a pas reçu le message attendu.");
  }
}
