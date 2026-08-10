import { afterEach, expect, test } from "vitest";

import { ScenarioEnvironment } from "./scenario-environment.js";
import { prepareKata } from "./scenario-fixtures.js";
import { SimClient } from "./sim-client.js";

let environment: ScenarioEnvironment | null = null;
afterEach(async () => environment?.close());

test("G2-PS-03 coupure wifi et rejeu outbox sans doublon", async () => {
  environment = await ScenarioEnvironment.start(8543);
  const { passageId } = await prepareKata(environment);
  const token = await environment.server.store.createToken("judge");
  await environment.server.store.bindToken(token, {
    role: "judge",
    slotId: "judge-2",
  });
  const slot = environment.server.store.state!.slots[1]!;
  slot.claimed = true;
  slot.displayName = "Camille";
  const first = await SimClient.connect(environment.server.origin);
  await first.hello("judge", { token });
  environment.setRevision(44);
  const cmd = {
    kind: "SUBMIT_DEDUCTION" as const,
    passageId,
    cellId: "cell3",
    passIndex: 0,
    criterionId: "bladePath",
  };
  expect(await first.command(cmd, "c-20")).toMatchObject({ revision: 45 });
  first.terminate();
  await expect.poll(() => slot.connected).toBe(false);
  expect(environment.server.store.state!.revision).toBe(46);

  const second = await SimClient.connect(environment.server.origin);
  expect(await second.hello("judge", { token })).toMatchObject({
    slotId: "judge-2",
  });
  await expect.poll(() => environment!.server.store.state!.revision).toBe(47);
  const replay = await second.command(cmd, "c-20");
  expect(replay).toMatchObject({ type: "ACK", revision: 47 });
  const deductions = environment.server.store.state!.scoresheets.flatMap(
    (sheet) => sheet.deductions,
  );
  expect(
    deductions.filter(
      ({ cellId, passIndex }) => cellId === "cell3" && passIndex === 0,
    ),
  ).toHaveLength(1);
  expect(
    (await environment.journal()).filter(({ cmdId }) => cmdId === "c-20"),
  ).toHaveLength(1);
  second.close();
});
