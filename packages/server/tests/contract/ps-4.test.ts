import { afterEach, expect, test } from "vitest";
import { WebSocket } from "ws";

import { ScenarioEnvironment } from "./scenario-environment.js";
import { prepareKata } from "./scenario-fixtures.js";
import { SimClient } from "./sim-client.js";

let environment: ScenarioEnvironment | null = null;
afterEach(async () => environment?.close());

test("G2-PS-04 changement forcé de tablette conserve le brouillon", async () => {
  environment = await ScenarioEnvironment.start(8544);
  const { passageId } = await prepareKata(environment);
  const oldToken = await environment.server.store.createToken("judge");
  await environment.server.store.bindToken(oldToken, {
    role: "judge",
    slotId: "judge-3",
  });
  const slot = environment.server.store.state!.slots[2]!;
  slot.claimed = true;
  slot.displayName = "Ancienne tablette";
  const oldTablet = await SimClient.connect(environment.server.origin);
  await oldTablet.hello("judge", { token: oldToken });
  await oldTablet.command(
    {
      kind: "SUBMIT_DEDUCTION",
      passageId,
      cellId: "cell1",
      passIndex: 0,
      criterionId: "form",
    },
    "draft-1",
  );
  await oldTablet.command(
    {
      kind: "SUBMIT_DEDUCTION",
      passageId,
      cellId: "cell1",
      passIndex: 1,
      criterionId: "posture",
    },
    "draft-2",
  );

  const replacement = await SimClient.connect(environment.server.origin);
  await replacement.hello("judge", {
    accessCode: environment.server.store.accessCode,
  });
  expect(
    await replacement.command(
      { kind: "CLAIM_SLOT", slotId: "judge-3" },
      "c-30",
    ),
  ).toMatchObject({ type: "ERROR", code: "SLOT_TAKEN" });
  expect(
    await replacement.command(
      {
        kind: "CLAIM_SLOT",
        slotId: "judge-3",
        displayName: "Nouvelle tablette",
        force: true,
      },
      "c-31",
    ),
  ).toMatchObject({ type: "ACK" });
  await oldTablet.error("SLOT_REVOKED");
  await expect.poll(() => oldTablet.socket.readyState).toBe(WebSocket.CLOSED);
  expect(
    [...environment.server.store.tokens.values()].filter(
      (binding) => binding.slotId === "judge-3",
    ),
  ).toHaveLength(1);
  expect(
    environment.server.store.state!.scoresheets.find(
      (sheet) =>
        sheet.judgeSlotId === "judge-3" && sheet.passageId === passageId,
    )?.deductions,
  ).toHaveLength(2);

  const resurrected = await SimClient.connect(environment.server.origin);
  resurrected.send({
    type: "HELLO",
    protocolVersion: 1,
    role: "judge",
    token: oldToken,
  });
  await resurrected.error("INVALID_TOKEN");
  replacement.close();
  resurrected.close();
});
