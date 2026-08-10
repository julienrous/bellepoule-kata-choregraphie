import { describe, expect, test } from "vitest";

import {
  computeCompetitionRanking,
  computeCompetitionResults,
} from "../../src/protocol/results.js";
import type {
  CompetitionState,
  PenaltyEntry,
  Scoresheet,
} from "../../src/protocol/state.js";
import { KATA_2025_2026_PROFILE } from "../../src/rules/defaults/kata-2025-2026.js";
import type { KataJudgeSheet } from "../../src/rules/types.js";
import { durandKataSheets, martinKataSheets } from "../fixtures/canonical.js";

const martinId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const durandId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const bernardId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function protocolSheets(
  entityId: string,
  input: KataJudgeSheet[],
): Scoresheet[] {
  return input.flatMap((sheet) => {
    const slot = `judge-${sheet.judgeSlot}`;
    return [
      {
        judgeSlotId: slot,
        passageId: `p-run1-${entityId}`,
        status: "validated" as const,
        validatedAtMs: 1,
        deductions: sheet.run1!.cells.flatMap((cell) =>
          cell.passes.flatMap((pass) =>
            pass.deductions.map((deduction, index) => ({
              id: `${entityId}-${slot}-${cell.cellId}-${pass.passIndex}-${index}`,
              cellId: cell.cellId,
              passIndex: pass.passIndex - 1,
              criterionId: deduction.deductionId,
              value: -1,
              atMs: 1,
            })),
          ),
        ),
        missedPasses: sheet.run1!.cells.flatMap((cell) =>
          cell.passes
            .filter(({ missed }) => missed)
            .map(({ passIndex }) => ({
              cellId: cell.cellId,
              passIndex: passIndex - 1,
            })),
        ),
        engagement: [],
        connections: [],
        phraseScores: [],
        missedPhrases: [],
        artistic: [],
      },
      {
        judgeSlotId: slot,
        passageId: `p-run2-${entityId}`,
        status: "validated" as const,
        validatedAtMs: 1,
        deductions: [],
        missedPasses: [],
        engagement: sheet.run2!.cells.flatMap((cell) =>
          Object.entries(cell.values).map(([criterionId, value]) => ({
            cellId: cell.cellId,
            criterionId,
            value,
          })),
        ),
        connections: sheet.run2!.connections.map(({ afterCellId, value }) => ({
          cellId: afterCellId,
          value: value ?? "not-evaluated",
        })),
        phraseScores: [],
        missedPhrases: [],
        artistic: [],
      },
    ];
  });
}

function penalty(id: string, entityId: string, defId: string): PenaltyEntry {
  const card = KATA_2025_2026_PROFILE.cards.find(
    (candidate) => candidate.id === defId,
  );
  return {
    id,
    kind: card ? "card" : "fixed-penalty",
    card: card?.color ?? null,
    penaltyId: card ? null : defId,
    entityId,
    passageId: null,
    reasonCode: card ? defId : null,
    customLabel: null,
    customValue: null,
    count: 1,
    status: "validated",
    origin: "table",
    proposedAtMs: 1,
    resolvedAtMs: 2,
    note: null,
  };
}

function canonicalState(): CompetitionState {
  const profile = structuredClone(KATA_2025_2026_PROFILE);
  if (profile.units.kind === "fixedCells")
    profile.units.cells[1]!.passCount = 4;
  const passage = (run: "run1" | "run2", entityId: string, order: number) => ({
    id: `p-${run}-${entityId}`,
    run,
    entityId,
    order,
    status: "done" as const,
    startedAtMs: 1,
    endedAtMs: 2,
    recordedTimes: {
      durationMs: 1_000,
      performanceMs: null,
      oppositionMs: null,
    },
    timePenaltySuggestion: [],
  });
  return {
    schemaVersion: 1,
    revision: 1,
    competitionId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    info: {
      name: "Open Kata de Test",
      mode: "kata",
      category: "dulon",
      date: "2026-03-14",
      level: "national",
      judgesCount: 3,
      presidentScores: false,
      status: "finished",
      demo: false,
    },
    rulesProfile: profile,
    competitors: [
      {
        id: martinId,
        lastName: "MARTIN",
        firstName: "Léa",
        license: null,
        club: null,
        ligue: null,
        birthDate: null,
        sex: "F",
        nation: "FRA",
        status: "active",
      },
      {
        id: durandId,
        lastName: "DURAND",
        firstName: "Hugo",
        license: null,
        club: null,
        ligue: null,
        birthDate: null,
        sex: "M",
        nation: "FRA",
        status: "active",
      },
      {
        id: bernardId,
        lastName: "BERNARD",
        firstName: "Zoé",
        license: null,
        club: null,
        ligue: null,
        birthDate: null,
        sex: "F",
        nation: "FRA",
        status: "forfeit",
      },
    ],
    teams: [],
    cellOrders: {
      [martinId]:
        profile.units.kind === "fixedCells"
          ? profile.units.cells.map(({ id }) => id)
          : [],
      [durandId]:
        profile.units.kind === "fixedCells"
          ? profile.units.cells.map(({ id }) => id)
          : [],
    },
    declaredConnections: {
      [martinId]: ["cell1", "cell2", "cell3", "cell4", "cell5"],
      [durandId]: [],
    },
    choreoProjects: {},
    runs: { run1: { status: "done" }, run2: { status: "done" } },
    passages: [
      passage("run1", martinId, 0),
      passage("run1", durandId, 1),
      passage("run2", martinId, 0),
      passage("run2", durandId, 1),
    ],
    conduct: {
      currentRun: null,
      currentPassageId: null,
      currentPhraseIndex: null,
      timers: {
        passage: {
          status: "idle",
          startedAtServerMs: null,
          accumulatedMs: 0,
          lastStoppedAtServerMs: null,
        },
        performance: {
          status: "idle",
          startedAtServerMs: null,
          accumulatedMs: 0,
          lastStoppedAtServerMs: null,
        },
        opposition: {
          status: "idle",
          startedAtServerMs: null,
          accumulatedMs: 0,
          lastStoppedAtServerMs: null,
        },
      },
    },
    scoresheets: [
      ...protocolSheets(martinId, martinKataSheets),
      ...protocolSheets(durandId, durandKataSheets),
    ],
    penalties: [
      penalty("10000000-0000-4000-8000-000000000001", martinId, "areaExit"),
      penalty("10000000-0000-4000-8000-000000000002", martinId, "lateCall"),
      penalty(
        "10000000-0000-4000-8000-000000000003",
        durandId,
        "missedGesture",
      ),
    ],
    votes: [],
    corrections: [],
    slots: [],
    publicDisplay: { publishedPassageIds: [] },
  };
}

describe("phase 3 protocol adapter", () => {
  test("computes the canonical judge means and ranking from authoritative state", () => {
    const state = canonicalState();
    const results = computeCompetitionResults(state);
    const martin = results.find(
      ({ entityId }) => entityId === martinId,
    )?.result;
    expect(martin?.componentScores["technical"]).toBe(68.5);
    expect(martin?.componentScores["engagement"]).toBeCloseTo(19.0625);
    expect(martin?.finalScore).toBeCloseTo(16.0125);
    expect(
      computeCompetitionRanking(state).map(
        ({ entityId, rank, status, finalScore }) => ({
          entityId,
          rank,
          status,
          finalScore,
        }),
      ),
    ).toEqual([
      { entityId: durandId, rank: 1, status: "ranked", finalScore: 16.125 },
      { entityId: martinId, rank: 2, status: "ranked", finalScore: 16.0125 },
      { entityId: bernardId, rank: null, status: "forfeit", finalScore: null },
    ]);
  });
});
