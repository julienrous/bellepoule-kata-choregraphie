import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { WebSocket } from "ws";

import { afterEach, expect, test } from "vitest";

import { startServer, type RunningServer } from "../../src/index.js";

let server: RunningServer | null = null;
let directory: string | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
  if (directory) await rm(directory, { force: true, recursive: true });
  directory = null;
});

test("G3 contract: table receives WELCOME, ACK and authoritative STATE", async () => {
  directory = await mkdtemp(resolve(tmpdir(), "kcsl-contract-"));
  server = await startServer({
    dataDirectory: directory,
    frontendMode: "test",
    startPort: 8520,
    endPort: 8520,
  });
  const socket = new WebSocket(server.origin.replace("http", "ws") + "/ws");
  const messages: Array<Record<string, unknown>> = [];
  socket.on("message", (raw) =>
    messages.push(JSON.parse(raw.toString()) as Record<string, unknown>),
  );
  await new Promise<void>((resolveOpen) =>
    socket.once("open", () => resolveOpen()),
  );
  socket.send(
    JSON.stringify({ type: "HELLO", protocolVersion: 1, role: "table" }),
  );
  await expect
    .poll(() => messages.some(({ type }) => type === "WELCOME"))
    .toBe(true);
  const cmdId = randomUUID();
  socket.send(
    JSON.stringify({
      type: "CMD",
      cmdId,
      cmd: {
        kind: "CREATE_COMPETITION",
        name: "Contrat G3",
        mode: "kata",
        category: "dulon",
        date: "2026-03-14",
        level: "regional",
        judgesCount: 3,
      },
    }),
  );
  await expect
    .poll(() =>
      messages.some(
        (message) => message["type"] === "ACK" && message["cmdId"] === cmdId,
      ),
    )
    .toBe(true);
  await expect
    .poll(() =>
      messages.some(
        (message) =>
          message["type"] === "STATE" &&
          (message["state"] as { info?: { name?: string } } | undefined)?.info
            ?.name === "Contrat G3",
      ),
    )
    .toBe(true);
  socket.close();
});

test("G3 contract: president validates a penalty proposed by the table", async () => {
  directory = await mkdtemp(resolve(tmpdir(), "kcsl-contract-"));
  server = await startServer({
    dataDirectory: directory,
    frontendMode: "test",
    startPort: 8521,
    endPort: 8521,
  });
  const table = new WebSocket(server.origin.replace("http", "ws") + "/ws");
  const tableMessages: Array<Record<string, unknown>> = [];
  table.on("message", (raw) =>
    tableMessages.push(JSON.parse(raw.toString()) as Record<string, unknown>),
  );
  await new Promise<void>((resolveOpen) =>
    table.once("open", () => resolveOpen()),
  );
  table.send(
    JSON.stringify({
      type: "HELLO",
      protocolVersion: 1,
      role: "table",
    }),
  );
  await expect
    .poll(() => tableMessages.some(({ type }) => type === "WELCOME"))
    .toBe(true);

  const sendTable = async (cmd: Record<string, unknown>): Promise<void> => {
    const cmdId = randomUUID();
    table.send(JSON.stringify({ type: "CMD", cmdId, cmd }));
    await expect
      .poll(() =>
        tableMessages.some(
          (message) => message["type"] === "ACK" && message["cmdId"] === cmdId,
        ),
      )
      .toBe(true);
  };
  await sendTable({
    kind: "CREATE_COMPETITION",
    name: "Sanctions",
    mode: "kata",
    category: "dulon",
    date: "2026-03-14",
    level: "regional",
    judgesCount: 3,
  });
  await sendTable({
    kind: "IMPORT_COMPETITORS",
    competitors: [
      {
        lastName: "MARTIN",
        firstName: "Léa",
        license: null,
        club: null,
        ligue: null,
        birthDate: null,
        sex: null,
        nation: "FRA",
      },
    ],
  });
  const competitorId = server.store.state!.competitors[0]!.id;
  await sendTable({
    kind: "PROPOSE_FIXED_PENALTY",
    entityId: competitorId,
    passageId: null,
    penaltyId: "areaExit",
  });
  const proposalId = server.store.state!.penalties[0]!.id;

  const president = new WebSocket(server.origin.replace("http", "ws") + "/ws");
  const presidentMessages: Array<Record<string, unknown>> = [];
  president.on("message", (raw) =>
    presidentMessages.push(
      JSON.parse(raw.toString()) as Record<string, unknown>,
    ),
  );
  await new Promise<void>((resolveOpen) =>
    president.once("open", () => resolveOpen()),
  );
  president.send(
    JSON.stringify({
      type: "HELLO",
      protocolVersion: 1,
      role: "president",
      accessCode: server.store.accessCode,
    }),
  );
  await expect
    .poll(() => presidentMessages.some(({ type }) => type === "WELCOME"))
    .toBe(true);
  const claimId = randomUUID();
  president.send(
    JSON.stringify({
      type: "CMD",
      cmdId: claimId,
      cmd: {
        kind: "CLAIM_SLOT",
        slotId: "president",
        displayName: "Solène",
      },
    }),
  );
  await expect
    .poll(() =>
      presidentMessages.some(
        (message) => message["type"] === "ACK" && message["cmdId"] === claimId,
      ),
    )
    .toBe(true);
  const resolveId = randomUUID();
  president.send(
    JSON.stringify({
      type: "CMD",
      cmdId: resolveId,
      cmd: {
        kind: "RESOLVE_PROPOSAL",
        proposalId,
        decision: "validated",
      },
    }),
  );
  await expect
    .poll(() => server?.store.state?.penalties[0]?.status)
    .toBe("validated");
  table.close();
  president.close();
});
