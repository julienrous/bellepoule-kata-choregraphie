import {
  CHOREO_2025_2026_PROFILE,
  computeCompetitionResults,
  type Command,
  type Team,
} from "@kcsl/shared";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { ApplicationStore, type CommandError } from "../src/store.js";

const directories: string[] = [];

const alpha: Team = {
  id: "team-alpha",
  name: "Alpha",
  club: "NANTES SL",
  status: "active",
  members: [
    {
      id: "alpha-1",
      lastName: "ROCHE",
      firstName: "Anna",
      license: "010130031001",
      role: "competitor",
      isCaptain: true,
    },
    {
      id: "alpha-2",
      lastName: "VIDAL",
      firstName: "Marc",
      license: "010130031002",
      role: "competitor",
      isCaptain: false,
    },
  ],
};

async function preparedChoreo(): Promise<ApplicationStore> {
  const directory = await mkdtemp(resolve(tmpdir(), "kcsl-phase5-"));
  directories.push(directory);
  const store = new ApplicationStore(directory);
  await store.initialize();
  const table = (command: Command) =>
    store.apply(command, {
      cmdId: randomUUID(),
      role: "table",
      slotId: null,
    });
  await table({
    kind: "CREATE_COMPETITION",
    name: "Open Chorégraphie de Test",
    mode: "choreo",
    category: "duel",
    date: "2026-03-14",
    level: "national",
    judgesCount: 3,
  });
  await table({
    kind: "ASSIGN_RULES_PROFILE",
    profile: CHOREO_2025_2026_PROFILE,
  });
  await table({ kind: "UPSERT_TEAM", team: alpha });
  await table({
    kind: "SET_CHOREO_PROJECT",
    teamId: alpha.id,
    project: {
      title: "Duel Alpha",
      phrases: [
        { index: 0, label: "Phrase 1", classification: "simple" },
        { index: 1, label: "Phrase 2", classification: "advanced" },
      ],
      announcedPerformanceMs: null,
      announcedOppositionMs: null,
      notes: null,
    },
  });
  await table({
    kind: "SET_RUNNING_ORDER",
    run: "run1",
    entityIds: [alpha.id],
  });
  for (let index = 1; index <= 3; index += 1) {
    await store.apply(
      { kind: "CLAIM_SLOT", slotId: `judge-${index}` },
      { cmdId: randomUUID(), role: "judge", slotId: null },
    );
  }
  await store.apply(
    { kind: "CLAIM_SLOT", slotId: "president" },
    { cmdId: randomUUID(), role: "president", slotId: null },
  );
  return store;
}

function act(
  store: ApplicationStore,
  role: "table" | "judge" | "president",
  command: Command,
  slotId: string | null = null,
) {
  return store.apply(command, { cmdId: randomUUID(), role, slotId });
}

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("phase 5 choreography workflow", () => {
  test("validates team bounds and locks the project after the passage starts", async () => {
    const store = await preparedChoreo();
    await expect(
      act(store, "table", {
        kind: "UPSERT_TEAM",
        team: {
          ...alpha,
          id: "invalid-team",
          members: [...alpha.members, { ...alpha.members[1]!, id: "alpha-3" }],
        },
      }),
    ).rejects.toEqual(
      expect.objectContaining<Partial<CommandError>>({ code: "OUT_OF_RANGE" }),
    );
    await act(store, "table", {
      kind: "START_PASSAGE",
      passageId: "p-run1-team-alpha",
    });
    await expect(
      act(store, "table", {
        kind: "SET_CHOREO_PROJECT",
        teamId: alpha.id,
        project: store.state!.choreoProjects[alpha.id]!,
      }),
    ).rejects.toEqual(
      expect.objectContaining<Partial<CommandError>>({ code: "BAD_STATE" }),
    );
  });

  test("scores every phrase and artistic criterion before validation", async () => {
    const store = await preparedChoreo();
    const passageId = "p-run1-team-alpha";
    await act(store, "table", { kind: "START_PASSAGE", passageId });
    await expect(
      act(
        store,
        "judge",
        {
          kind: "SET_PHRASE_SCORE",
          passageId,
          phraseIndex: 1,
          criterionId: "actions",
          value: 3,
        },
        "judge-1",
      ),
    ).rejects.toEqual(
      expect.objectContaining<Partial<CommandError>>({ code: "BAD_STATE" }),
    );
    await act(store, "table", {
      kind: "SET_CURRENT_PHRASE",
      passageId,
      phraseIndex: 1,
    });
    for (let judge = 1; judge <= 3; judge += 1) {
      for (const phraseIndex of [0, 1]) {
        for (const [criterionId, value] of [
          ["actions", 3],
          ["movements", 2],
          ["gesture", 3],
        ] as const) {
          await act(
            store,
            "judge",
            {
              kind: "SET_PHRASE_SCORE",
              passageId,
              phraseIndex,
              criterionId,
              value,
            },
            `judge-${judge}`,
          );
        }
      }
      for (const criterionId of [
        "story",
        "scenography",
        "stageSpace",
        "harmony",
        "acting",
      ]) {
        await act(
          store,
          "judge",
          {
            kind: "SET_ARTISTIC_SCORE",
            passageId,
            criterionId,
            value: 1.5,
          },
          `judge-${judge}`,
        );
      }
    }
    await expect(
      act(
        store,
        "judge",
        { kind: "VALIDATE_SCORESHEET", passageId },
        "judge-1",
      ),
    ).rejects.toEqual(
      expect.objectContaining<Partial<CommandError>>({ code: "BAD_STATE" }),
    );
    await act(store, "table", { kind: "END_PASSAGE", passageId });
    for (let judge = 1; judge <= 3; judge += 1) {
      await act(
        store,
        "judge",
        { kind: "VALIDATE_SCORESHEET", passageId },
        `judge-${judge}`,
      );
    }
    const result = computeCompetitionResults(store.state!)[0]!.result!;
    expect(result.componentScores).toEqual({ n1: 14.4, n2: 7.5 });
    expect(result.finalScore).toBeCloseTo(21.9);
  });

  test("suggests formula penalties and applies a strict-majority vote only after president validation", async () => {
    const store = await preparedChoreo();
    const passageId = "p-run1-team-alpha";
    await act(store, "table", {
      kind: "SET_RECORDED_TIMES",
      passageId,
      performanceMs: 252_000,
      oppositionMs: 155_000,
    });
    expect(store.state!.passages[0]!.timePenaltySuggestion).toEqual([
      expect.objectContaining({
        reasonCode: "overDurationCard",
        count: 2,
        detail: "Dépassement 12 s → carton rouge ×2 (−2)",
      }),
    ]);
    await act(store, "table", {
      kind: "PROPOSE_CARD",
      entityId: alpha.id,
      passageId,
      card: "red",
      reasonCode: "overDurationCard",
      count: 2,
    });
    const proposalId = store.state!.penalties[0]!.id;
    await act(
      store,
      "president",
      {
        kind: "OPEN_VOTE",
        subject: { kind: "penalty", proposalId },
      },
      "president",
    );
    const voteId = store.state!.votes[0]!.id;
    store.state!.slots.find(({ slotId }) => slotId === "judge-3")!.connected =
      false;
    await act(
      store,
      "judge",
      {
        kind: "CAST_VOTE",
        voteId,
        choice: "against",
      },
      "judge-1",
    );
    await act(
      store,
      "judge",
      { kind: "CAST_VOTE", voteId, choice: "for" },
      "judge-1",
    );
    await act(
      store,
      "judge",
      {
        kind: "CAST_VOTE",
        voteId,
        choice: "for",
      },
      "judge-2",
    );
    await act(store, "president", { kind: "CLOSE_VOTE", voteId }, "president");
    expect(store.state!.votes[0]).toEqual(
      expect.objectContaining({
        status: "closed",
        result: "accepted",
        electorate: ["judge-1", "judge-2", "judge-3"],
      }),
    );
    expect(store.state!.penalties[0]!.status).toBe("awaiting-president");
    await act(
      store,
      "president",
      {
        kind: "RESOLVE_PROPOSAL",
        proposalId,
        decision: "validated",
      },
      "president",
    );
    expect(store.state!.penalties[0]!.status).toBe("validated");
  });

  test("suggests the regional battle opposition deficit with started percents", async () => {
    const store = await preparedChoreo();
    await act(store, "table", {
      kind: "UPDATE_COMPETITION",
      category: "battle",
      level: "regional",
    });
    await act(store, "table", {
      kind: "SET_RECORDED_TIMES",
      passageId: "p-run1-team-alpha",
      performanceMs: 300_000,
      oppositionMs: 138_000,
    });
    expect(store.state!.passages[0]!.timePenaltySuggestion).toContainEqual(
      expect.objectContaining({
        reasonCode: "missingOppositionCard",
        count: 4,
        detail: "4 % d’opposition manquants → −4",
      }),
    );
  });
});
