import { afterEach, expect, test } from "vitest";

import { ScenarioEnvironment } from "./scenario-environment.js";
import { prepareChoreo } from "./scenario-fixtures.js";

let environment: ScenarioEnvironment | null = null;
afterEach(async () => environment?.close());

test("G2-PS-06 vote carton vert avec un juge déconnecté", async () => {
  environment = await ScenarioEnvironment.start(8546);
  const { passageId } = await prepareChoreo(environment);
  const state = environment.server.store.state!;
  for (let index = 1; index <= 5; index += 1) {
    const slotId = `judge-${index}`;
    state.slots[index - 1]!.claimed = true;
    state.slots[index - 1]!.connected = index !== 4;
    const token = await environment.server.store.createToken("judge");
    await environment.server.store.bindToken(token, { role: "judge", slotId });
  }
  state.slots.find(({ slotId }) => slotId === "president")!.claimed = true;

  await environment.apply(
    { kind: "OPEN_VOTE", subject: { kind: "greenCard", passageId } },
    "c-50",
  );
  const vote = state.votes[0]!;
  expect(vote.electorate).toEqual([
    "judge-1",
    "judge-2",
    "judge-3",
    "judge-4",
    "judge-5",
  ]);
  for (const [index, slotId] of [
    "judge-1",
    "judge-2",
    "judge-3",
    "judge-5",
  ].entries())
    await environment.apply(
      { kind: "CAST_VOTE", voteId: vote.id, choice: "for" },
      `c-${51 + index}`,
      "judge",
      slotId,
    );
  await environment.apply(
    { kind: "CLOSE_VOTE", voteId: vote.id },
    "c-55",
    "president",
    "president",
  );
  expect(vote).toMatchObject({ status: "closed", result: "accepted" });
  const green = state.penalties.find(({ card }) => card === "green")!;
  expect(green).toMatchObject({ origin: "vote", status: "awaiting-president" });
  await environment.apply(
    { kind: "RESOLVE_PROPOSAL", proposalId: green.id, decision: "validated" },
    "c-56",
    "president",
    "president",
  );
  expect(green.status).toBe("validated");
  await expect(
    environment.apply(
      { kind: "CAST_VOTE", voteId: vote.id, choice: "for" },
      "late-judge-4",
      "judge",
      "judge-4",
    ),
  ).rejects.toMatchObject({ code: "VOTE_NOT_OPEN" });
  expect(state.votes).toHaveLength(1);
});
