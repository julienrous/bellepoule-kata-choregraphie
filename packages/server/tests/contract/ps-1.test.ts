import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { afterEach, expect, test } from "vitest";

import { KATA_2025_2026_PROFILE } from "@kcsl/shared";

import { ScenarioEnvironment } from "./scenario-environment.js";
import { SimClient } from "./sim-client.js";

let environment: ScenarioEnvironment | null = null;
afterEach(async () => environment?.close());

test("G2-PS-01 appairage nominal par QR", async () => {
  environment = await ScenarioEnvironment.start(8541);
  await environment.apply(
    {
      kind: "CREATE_COMPETITION",
      name: "PS-1",
      mode: "kata",
      category: "dulon",
      date: "2026-08-10",
      level: "regional",
      judgesCount: 3,
    },
    "setup-create",
  );
  await environment.apply(
    { kind: "ASSIGN_RULES_PROFILE", profile: KATA_2025_2026_PROFILE },
    "setup-profile",
  );
  environment.setRevision(12);

  const judge = await SimClient.connect(environment.server.origin);
  const welcome = await judge.hello("judge", {
    accessCode: environment.server.store.accessCode,
  });
  expect(welcome.slotId).toBeNull();
  const ack = await judge.command(
    { kind: "CLAIM_SLOT", slotId: "judge-2", displayName: "Camille" },
    "c-01",
  );
  expect(ack).toMatchObject({ type: "ACK", revision: 13 });
  const state = await judge.state((value) => value.revision === 13);
  expect(
    state.state.slots.find(({ slotId }) => slotId === "judge-2"),
  ).toMatchObject({
    claimed: true,
    connected: true,
    displayName: "Camille",
  });
  const session = JSON.parse(
    await readFile(
      resolve(environment.directory, "server-session.json"),
      "utf8",
    ),
  ) as { tokens: Array<[string, { slotId: string | null }]> };
  expect(session.tokens).toContainEqual([
    judge.token,
    { role: "judge", slotId: "judge-2" },
  ]);
  judge.close();
});
