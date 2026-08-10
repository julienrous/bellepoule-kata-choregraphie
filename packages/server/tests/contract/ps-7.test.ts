import { afterEach, expect, test } from "vitest";

import { ScenarioEnvironment } from "./scenario-environment.js";
import { prepareKata } from "./scenario-fixtures.js";

let environment: ScenarioEnvironment | null = null;
afterEach(async () => environment?.close());

test("G2-PS-07 correction post-validation auditée", async () => {
  environment = await ScenarioEnvironment.start(8547);
  const { passageId, state } = await prepareKata(environment, "run2");
  state.slots[1]!.claimed = true;
  await environment.apply(
    {
      kind: "SET_ENGAGEMENT_SCORE",
      passageId,
      cellId: "cell5",
      criterionId: "fluidity",
      value: 7,
    },
    "setup-score",
    "judge",
    "judge-2",
  );
  const sheet = state.scoresheets.find(
    (candidate) =>
      candidate.judgeSlotId === "judge-2" && candidate.passageId === passageId,
  )!;
  sheet.status = "validated";
  sheet.validatedAtMs = Date.now();
  await expect(
    environment.apply(
      {
        kind: "SET_ENGAGEMENT_SCORE",
        passageId,
        cellId: "cell5",
        criterionId: "fluidity",
        value: 8,
      },
      "c-60",
      "judge",
      "judge-2",
    ),
  ).rejects.toMatchObject({ code: "SHEET_VALIDATED" });
  const reason =
    "Erreur de saisie constatée avec le juge 2 — 9 annoncé oralement.";
  const patch = {
    op: "SET_ENGAGEMENT" as const,
    cellId: "cell5",
    criterionId: "fluidity",
    value: 9,
  };
  await environment.apply(
    { kind: "CORRECT_SCORE", judgeSlotId: "judge-2", passageId, patch, reason },
    "c-61",
  );
  expect(sheet.status).toBe("validated");
  expect(
    sheet.engagement.find(
      (entry) => entry.cellId === "cell5" && entry.criterionId === "fluidity",
    )?.value,
  ).toBe(9);
  expect(state.corrections.at(-1)).toMatchObject({ reason, patch });
  const event = (await environment.journal()).find(
    ({ cmdId }) => cmdId === "c-61",
  )!;
  expect(event["cmd"]).toMatchObject({ patch, reason });
});
