import { KATA_2025_2026_PROFILE, type Command } from "@kcsl/shared";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { ApplicationStore, type CommandError } from "../src/store.js";

const directories: string[] = [];

async function preparedStore(): Promise<{
  competitorId: string;
  run1Id: string;
  run2Id: string;
  store: ApplicationStore;
}> {
  const directory = await mkdtemp(resolve(tmpdir(), "kcsl-phase4-"));
  directories.push(directory);
  const store = new ApplicationStore(directory);
  await store.initialize();
  const table = async (command: Command) =>
    store.apply(command, {
      cmdId: randomUUID(),
      role: "table",
      slotId: null,
    });
  await table({
    kind: "CREATE_COMPETITION",
    name: "Open Kata de Test",
    mode: "kata",
    category: "dulon",
    date: "2026-03-14",
    level: "national",
    judgesCount: 3,
  });
  await table({
    kind: "ASSIGN_RULES_PROFILE",
    profile: KATA_2025_2026_PROFILE,
  });
  await table({
    kind: "IMPORT_COMPETITORS",
    competitors: [
      {
        lastName: "MARTIN",
        firstName: "Léa",
        license: null,
        club: "PARIS ASL",
        ligue: null,
        birthDate: null,
        sex: "F",
        nation: "FRA",
      },
    ],
  });
  const competitorId = store.state!.competitors[0]!.id;
  await table({
    kind: "SET_CELL_ORDER",
    competitorId,
    cellIds:
      KATA_2025_2026_PROFILE.units.kind === "fixedCells"
        ? KATA_2025_2026_PROFILE.units.cells.map(({ id }) => id)
        : [],
  });
  await table({
    kind: "SET_DECLARED_CONNECTIONS",
    competitorId,
    afterCellIds: ["cell1"],
  });
  await table({
    kind: "SET_RUNNING_ORDER",
    run: "run1",
    entityIds: [competitorId],
  });
  await table({
    kind: "SET_RUNNING_ORDER",
    run: "run2",
    entityIds: [competitorId],
  });
  return {
    competitorId,
    run1Id: `p-run1-${competitorId}`,
    run2Id: `p-run2-${competitorId}`,
    store,
  };
}

function judge(store: ApplicationStore, command: Command) {
  return store.apply(command, {
    cmdId: randomUUID(),
    role: "judge",
    slotId: "judge-1",
  });
}

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe("phase 4 judge and president commands", () => {
  test("enforces passage state and supports precise and last deduction removal", async () => {
    const { run1Id, store } = await preparedStore();
    await expect(
      judge(store, {
        kind: "SUBMIT_DEDUCTION",
        passageId: run1Id,
        cellId: "cell1",
        passIndex: 0,
        criterionId: "form",
      }),
    ).rejects.toEqual(
      expect.objectContaining<Partial<CommandError>>({ code: "BAD_STATE" }),
    );

    await store.apply(
      { kind: "START_PASSAGE", passageId: run1Id },
      { cmdId: randomUUID(), role: "table", slotId: null },
    );
    await judge(store, {
      kind: "SUBMIT_DEDUCTION",
      passageId: run1Id,
      cellId: "cell1",
      passIndex: 0,
      criterionId: "form",
    });
    await judge(store, {
      kind: "SUBMIT_DEDUCTION",
      passageId: run1Id,
      cellId: "cell1",
      passIndex: 0,
      criterionId: "bladePath",
    });
    expect(
      store.state!.scoresheets[0]!.deductions.map(({ value }) => value),
    ).toEqual([-1.5, -1]);

    await judge(store, { kind: "UNDO_LAST_DEDUCTION", passageId: run1Id });
    const firstId = store.state!.scoresheets[0]!.deductions[0]!.id;
    await judge(store, {
      kind: "REMOVE_DEDUCTION",
      passageId: run1Id,
      deductionId: firstId,
    });
    expect(store.state!.scoresheets[0]!.deductions).toEqual([]);
  });

  test("requires all run 2 cells and declared connections before validation", async () => {
    const { run2Id, store } = await preparedStore();
    await store.apply(
      { kind: "START_PASSAGE", passageId: run2Id },
      { cmdId: randomUUID(), role: "table", slotId: null },
    );
    await store.apply(
      { kind: "END_PASSAGE", passageId: run2Id },
      { cmdId: randomUUID(), role: "table", slotId: null },
    );
    await expect(
      judge(store, { kind: "VALIDATE_SCORESHEET", passageId: run2Id }),
    ).rejects.toEqual(
      expect.objectContaining<Partial<CommandError>>({
        code: "SHEET_INCOMPLETE",
      }),
    );

    for (const cell of KATA_2025_2026_PROFILE.units.kind === "fixedCells"
      ? KATA_2025_2026_PROFILE.units.cells
      : []) {
      for (const criterionId of ["fluidity", "interpretation", "focus"]) {
        await judge(store, {
          kind: "SET_ENGAGEMENT_SCORE",
          passageId: run2Id,
          cellId: cell.id,
          criterionId,
          value: 0,
        });
      }
    }
    await judge(store, {
      kind: "SET_CONNECTION_SCORE",
      passageId: run2Id,
      cellId: "cell1",
      value: "not-evaluated",
    });
    await judge(store, { kind: "VALIDATE_SCORESHEET", passageId: run2Id });
    expect(store.state!.scoresheets[0]!.status).toBe("validated");
  });

  test("lets the president add an immediate custom kata card and eliminate with black", async () => {
    const { competitorId, run1Id, store } = await preparedStore();
    const president = (command: Command) =>
      store.apply(command, {
        cmdId: randomUUID(),
        role: "president",
        slotId: "president",
      });
    await president({
      kind: "ADD_CUSTOM_CARD",
      entityId: competitorId,
      passageId: run1Id,
      card: "red",
      customLabel: "Comportement dangereux hors passage",
      value: -1,
    });
    expect(store.state!.penalties[0]).toEqual(
      expect.objectContaining({
        customValue: -1,
        origin: "president",
        status: "validated",
      }),
    );
    await president({
      kind: "ADD_CUSTOM_CARD",
      entityId: competitorId,
      passageId: null,
      card: "black",
      customLabel: "Faute contre l’esprit sportif",
    });
    expect(store.state!.competitors[0]!.status).toBe("eliminated");
    expect(store.state!.penalties[1]!.customValue).toBeNull();
  });
});
