import { afterEach, expect, test } from "vitest";

import { ScenarioEnvironment } from "./scenario-environment.js";
import { prepareKata } from "./scenario-fixtures.js";
import { SimClient } from "./sim-client.js";

let environment: ScenarioEnvironment | null = null;
afterEach(async () => environment?.close());

test("G2-PS-02 saisie kata run 1 avec undo", async () => {
  environment = await ScenarioEnvironment.start(8542);
  const { passageId } = await prepareKata(environment);
  const token = await environment.server.store.createToken("judge");
  await environment.server.store.bindToken(token, {
    role: "judge",
    slotId: "judge-2",
  });
  environment.server.store.state!.slots[1]!.claimed = true;

  const judge = await SimClient.connect(environment.server.origin);
  await judge.hello("judge", { token });
  environment.setRevision(40);
  const command = (criterionId: string) => ({
    kind: "SUBMIT_DEDUCTION" as const,
    passageId,
    cellId: "cell2",
    passIndex: 1,
    criterionId,
  });
  expect(await judge.command(command("form"), "c-10")).toMatchObject({
    revision: 41,
  });
  expect(await judge.command(command("bladePath"), "c-11")).toMatchObject({
    revision: 42,
  });
  expect(
    await judge.command({ kind: "UNDO_LAST_DEDUCTION", passageId }, "c-12"),
  ).toMatchObject({ revision: 43 });
  expect(
    await judge.command({ kind: "UNDO_LAST_DEDUCTION", passageId }, "c-13"),
  ).toMatchObject({ revision: 44 });
  expect(
    await judge.command({ kind: "UNDO_LAST_DEDUCTION", passageId }, "c-14"),
  ).toMatchObject({ type: "ERROR", code: "NOTHING_TO_UNDO" });
  expect(environment.server.store.state!.revision).toBe(44);
  expect(
    environment.server.store.state!.scoresheets[0]!.deductions,
  ).toHaveLength(0);
  const scenarioEvents = (await environment.journal()).filter(({ cmdId }) =>
    String(cmdId).startsWith("c-1"),
  );
  expect(scenarioEvents.map(({ cmdId }) => cmdId)).toEqual([
    "c-10",
    "c-11",
    "c-12",
    "c-13",
  ]);
  const firstState = scenarioEvents[0]!["state"] as {
    scoresheets: Array<{ deductions: Array<{ value: number }> }>;
  };
  expect(firstState.scoresheets[0]!.deductions[0]!.value).toBe(-1.5);
  judge.close();
});
