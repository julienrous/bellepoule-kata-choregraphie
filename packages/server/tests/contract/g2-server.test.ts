import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { WebSocket } from "ws";
import { commandSchema, type Command, type Role } from "@kcsl/shared";

import { afterEach, describe, expect, test } from "vitest";

import { startServer, type RunningServer } from "../../src/index.js";
import { ApplicationStore, commandAllowedForRole } from "../../src/store.js";

interface Message {
  type: string;
  code?: string;
  cmdId?: string;
  revision?: number;
  state?: { revision: number };
  token?: string;
}

const servers: RunningServer[] = [];
const directories: string[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
  await Promise.all(
    directories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

async function running(
  port: number,
  options: { pingIntervalMs?: number; presenceTimeoutMs?: number } = {},
): Promise<RunningServer> {
  const directory = await mkdtemp(resolve(tmpdir(), "kcsl-g2-contract-"));
  directories.push(directory);
  const server = await startServer({
    dataDirectory: directory,
    frontendMode: "test",
    startPort: port,
    endPort: port,
    ...options,
  });
  servers.push(server);
  return server;
}

async function connect(server: RunningServer): Promise<{
  messages: Message[];
  socket: WebSocket;
}> {
  const socket = new WebSocket(server.origin.replace("http", "ws") + "/ws");
  const messages: Message[] = [];
  socket.on("message", (raw) =>
    messages.push(JSON.parse(raw.toString()) as Message),
  );
  await new Promise<void>((resolveOpen) => socket.once("open", resolveOpen));
  return { messages, socket };
}

async function waitFor(
  messages: Message[],
  predicate: (message: Message) => boolean,
): Promise<Message> {
  await expect.poll(() => messages.find(predicate)).toBeTruthy();
  return messages.find(predicate)!;
}

describe("G2 server protocol", () => {
  test("G2-SRV-03 applique exhaustivement la matrice rôle × commande", () => {
    const tableOnly = new Set<Command["kind"]>([
      "CREATE_COMPETITION",
      "LOAD_COMPETITION",
      "UPDATE_COMPETITION",
      "ASSIGN_RULES_PROFILE",
      "IMPORT_COMPETITORS",
      "UPSERT_COMPETITOR",
      "REMOVE_COMPETITOR",
      "UPSERT_TEAM",
      "REMOVE_TEAM",
      "SET_CHOREO_PROJECT",
      "SET_CELL_ORDER",
      "SET_DECLARED_CONNECTIONS",
      "SET_RUNNING_ORDER",
      "SET_COMPETITOR_STATUS",
      "START_RUN",
      "PAUSE_RUN",
      "END_RUN",
      "START_PASSAGE",
      "PAUSE_PASSAGE",
      "END_PASSAGE",
      "TIMER_START",
      "TIMER_STOP",
      "TIMER_RESET",
      "TIMER_ADJUST",
      "SET_RECORDED_TIMES",
      "SET_CURRENT_PHRASE",
      "PROPOSE_CARD",
      "PROPOSE_FIXED_PENALTY",
      "CORRECT_SCORE",
      "PUBLISH_RESULT",
      "FREE_SLOT",
      "REGENERATE_ACCESS_CODE",
      "START_DEMO",
      "EXIT_DEMO",
    ]);
    const judgeScoring = new Set<Command["kind"]>([
      "SUBMIT_DEDUCTION",
      "UNDO_LAST_DEDUCTION",
      "REMOVE_DEDUCTION",
      "MARK_PASS_MISSED",
      "UNMARK_PASS_MISSED",
      "SET_ENGAGEMENT_SCORE",
      "SET_CONNECTION_SCORE",
      "SET_PHRASE_SCORE",
      "SET_ARTISTIC_SCORE",
      "MARK_PHRASE_MISSED",
      "UNMARK_PHRASE_MISSED",
      "VALIDATE_SCORESHEET",
    ]);
    const kinds = commandSchema.options.map(
      (schema) => schema.shape.kind.value as Command["kind"],
    );
    expect(new Set(kinds).size).toBe(kinds.length);
    for (const kind of kinds) {
      const expected: Record<Role, boolean> = {
        table: tableOnly.has(kind) || kind === "OPEN_VOTE",
        judge:
          kind === "CLAIM_SLOT" ||
          kind === "CAST_VOTE" ||
          judgeScoring.has(kind),
        president: [
          "CLAIM_SLOT",
          "RESOLVE_PROPOSAL",
          "ADD_CUSTOM_CARD",
          "OPEN_VOTE",
          "CAST_VOTE",
          "CLOSE_VOTE",
        ].includes(kind),
        public: false,
      };
      for (const role of ["table", "judge", "president", "public"] as const)
        expect(commandAllowedForRole(role, kind), `${role} × ${kind}`).toBe(
          expected[role],
        );
    }
    for (const kind of judgeScoring)
      expect(commandAllowedForRole("president", kind, true)).toBe(true);
  });

  test("G2-SRV-01/02 valide Zod, l'authentification et l'ordre ACK puis STATE", async () => {
    expect(
      commandSchema.safeParse({
        kind: "SET_PHRASE_SCORE",
        passageId: "passage-1",
        phraseIndex: 0,
        criterionId: "actions",
        value: 3,
      }).success,
    ).toBe(true);
    const server = await running(8530);
    const { messages, socket } = await connect(server);

    socket.send(
      JSON.stringify({
        type: "CMD",
        cmdId: "before-hello",
        cmd: { kind: "REGENERATE_ACCESS_CODE" },
      }),
    );
    await waitFor(messages, (message) => message.code === "NOT_AUTHENTICATED");
    expect(server.store.state).toBeNull();

    socket.send(JSON.stringify({ type: "PONG", extra: true }));
    await waitFor(messages, (message) => message.code === "MALFORMED_MESSAGE");
    expect(server.store.state).toBeNull();

    socket.send(
      JSON.stringify({ type: "HELLO", protocolVersion: 99, role: "table" }),
    );
    await waitFor(
      messages,
      (message) => message.code === "PROTOCOL_VERSION_MISMATCH",
    );
    expect(socket.readyState).toBe(WebSocket.OPEN);

    socket.send(
      JSON.stringify({ type: "HELLO", protocolVersion: 1, role: "table" }),
    );
    await waitFor(messages, (message) => message.type === "WELCOME");
    messages.length = 0;
    const cmdId = randomUUID();
    socket.send(
      JSON.stringify({
        type: "CMD",
        cmdId,
        cmd: {
          kind: "CREATE_COMPETITION",
          name: "Pipeline G2",
          mode: "kata",
          category: "dulon",
          date: "2026-08-10",
          level: "regional",
          judgesCount: 3,
        },
      }),
    );
    await waitFor(messages, (message) => message.type === "STATE");
    expect(
      messages.findIndex((message) => message.type === "ACK"),
    ).toBeLessThan(messages.findIndex((message) => message.type === "STATE"));
    const journal = await readFile(
      resolve(
        server.store.dataDirectory,
        `events-${server.store.state!.competitionId}.jsonl`,
      ),
      "utf8",
    );
    expect(journal).toContain(cmdId);
    expect(journal).toContain('"state"');
    socket.close();
  });

  test("G2-SRV-02/13 refuse une Origin étrangère et les commandes publiques", async () => {
    const server = await running(8531);
    const forbidden = new WebSocket(
      server.origin.replace("http", "ws") + "/ws",
      { origin: "https://example.org" },
    );
    const status = await new Promise<number>((resolveStatus) =>
      forbidden.once("unexpected-response", (_request, response) =>
        resolveStatus(response.statusCode ?? 0),
      ),
    );
    expect(status).toBe(403);

    const { messages, socket } = await connect(server);
    socket.send(
      JSON.stringify({ type: "HELLO", protocolVersion: 1, role: "public" }),
    );
    await waitFor(messages, (message) => message.type === "WELCOME");
    socket.send(
      JSON.stringify({
        type: "CMD",
        cmdId: randomUUID(),
        cmd: { kind: "REGENERATE_ACCESS_CODE" },
      }),
    );
    await waitFor(messages, (message) => message.code === "ROLE_FORBIDDEN");
    socket.close();
  });

  test("G2-SRV-05/10 RESYNC ne répond qu'au demandeur", async () => {
    const server = await running(8532);
    const first = await connect(server);
    const second = await connect(server);
    for (const client of [first, second]) {
      client.socket.send(
        JSON.stringify({ type: "HELLO", protocolVersion: 1, role: "public" }),
      );
      await waitFor(client.messages, (message) => message.type === "WELCOME");
      client.messages.length = 0;
    }

    first.socket.send(JSON.stringify({ type: "RESYNC" }));
    await waitFor(first.messages, (message) => message.type === "RESET");
    await new Promise((resolveWait) => setTimeout(resolveWait, 50));
    expect(second.messages).toEqual([]);
    first.socket.close();
    second.socket.close();
  });

  test("G2-SRV-09 ferme une connexion sans PONG", async () => {
    const server = await running(8533, {
      pingIntervalMs: 15,
      presenceTimeoutMs: 45,
    });
    const { messages, socket } = await connect(server);
    socket.send(
      JSON.stringify({ type: "HELLO", protocolVersion: 1, role: "public" }),
    );
    await waitFor(messages, (message) => message.type === "WELCOME");
    const closeCode = await new Promise<number>((resolveClose) =>
      socket.once("close", (code) => resolveClose(code)),
    );
    expect(closeCode).toBe(4000);
  });

  test("G2-SRV-04 borne et restaure les 2 000 derniers cmdId", async () => {
    const directory = await mkdtemp(resolve(tmpdir(), "kcsl-g2-lru-"));
    directories.push(directory);
    const ids = Array.from({ length: 2_050 }, (_, index) => `cmd-${index}`);
    await writeFile(
      resolve(directory, "server-session.json"),
      JSON.stringify({ accessCode: "ABC123", processedCommandIds: ids }),
      "utf8",
    );
    const store = new ApplicationStore(directory);
    await store.initialize();
    expect(store.processedCommandIds.size).toBe(2_000);
    expect(store.processedCommandIds.has("cmd-0")).toBe(false);
    expect(store.processedCommandIds.has("cmd-49")).toBe(false);
    expect(store.processedCommandIds.has("cmd-50")).toBe(true);
    expect(store.processedCommandIds.has("cmd-2049")).toBe(true);
  });

  test("G2-SRV-07/08 rejoue le journal si le snapshot manque ou est corrompu", async () => {
    const directory = await mkdtemp(resolve(tmpdir(), "kcsl-g2-replay-"));
    directories.push(directory);
    const first = new ApplicationStore(directory);
    await first.initialize();
    const created = await first.apply(
      {
        kind: "CREATE_COMPETITION",
        name: "Avant journal",
        mode: "kata",
        category: "dulon",
        date: "2026-08-10",
        level: "regional",
        judgesCount: 3,
      },
      { cmdId: "create", role: "table", slotId: null },
    );
    await first.apply(
      { kind: "UPDATE_COMPETITION", name: "Récupéré du journal" },
      { cmdId: "recover-me", role: "table", slotId: null },
    );
    const snapshot = resolve(
      directory,
      `competition-${created!.competitionId}.json`,
    );
    await writeFile(snapshot, "{snapshot tronqué", "utf8");

    const restarted = new ApplicationStore(directory);
    await restarted.initialize();
    expect(restarted.state?.info.name).toBe("Récupéré du journal");
    expect(restarted.processedCommandIds.has("recover-me")).toBe(true);
  });
});
