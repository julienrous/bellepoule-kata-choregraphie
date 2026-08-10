import { afterEach, expect, test } from "vitest";

import { ScenarioEnvironment } from "./scenario-environment.js";
import { prepareKata } from "./scenario-fixtures.js";
import { SimClient } from "./sim-client.js";

let environment: ScenarioEnvironment | null = null;
afterEach(async () => environment?.close());

test("G2-PS-05 carton table validé par le président et dédupliqué", async () => {
  environment = await ScenarioEnvironment.start(8545);
  const { entityId, passageId } = await prepareKata(environment);
  environment.server.store.state!.passages.find(
    ({ id }) => id === passageId,
  )!.status = "done";

  const table = await SimClient.connect(environment.server.origin);
  await table.hello("table");
  expect(
    await table.command(
      {
        kind: "PROPOSE_CARD",
        entityId,
        passageId,
        card: "red",
        reasonCode: "overDurationCard",
        count: 2,
        note: "19 s de dépassement",
      },
      "c-40",
    ),
  ).toMatchObject({ type: "ACK" });
  const proposal = environment.server.store.state!.penalties.at(-1)!;
  expect(proposal).toMatchObject({ status: "proposed", count: 2 });

  const president = await SimClient.connect(environment.server.origin);
  await president.hello("president", {
    accessCode: environment.server.store.accessCode,
  });
  await president.command(
    { kind: "CLAIM_SLOT", slotId: "president", displayName: "Solène" },
    "claim-president",
  );
  const resolve = {
    kind: "RESOLVE_PROPOSAL" as const,
    proposalId: proposal.id,
    decision: "validated" as const,
  };
  const first = await president.command(resolve, "c-41");
  expect(first).toMatchObject({ type: "ACK" });
  expect(proposal.status).toBe("validated");
  const formula =
    environment.server.store.state!.rulesProfile!.formulaPenalties.find(
      ({ id }) => id === "overDuration",
    )!;
  expect(formula.pointsPerUnit * proposal.count).toBe(-2);
  const revision = environment.server.store.state!.revision;
  const eventCount = (await environment.journal()).length;
  expect(await president.command(resolve, "c-41")).toMatchObject({ revision });
  expect(await environment.journal()).toHaveLength(eventCount);
  table.close();
  president.close();
});
