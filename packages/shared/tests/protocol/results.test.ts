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
import { CHOREO_2025_2026_PROFILE } from "../../src/rules/defaults/choreo-2025-2026.js";
import { KATA_2025_2026_PROFILE } from "../../src/rules/defaults/kata-2025-2026.js";
import type { KataJudgeSheet } from "../../src/rules/types.js";
import {
  alphaChoreoSheets,
  alphaDeclaredPhrases,
  betaChoreoSheets,
  betaDeclaredPhrases,
  durandKataSheets,
  martinKataSheets,
} from "../fixtures/canonical.js";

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

  test("adapts the canonical seven-judge choreography state with votes and timing", () => {
    const entityId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const state = canonicalState();
    state.info = {
      ...state.info,
      name: "Open Chorégraphie de Test",
      mode: "choreo",
      category: "duel",
      judgesCount: 7,
    };
    state.rulesProfile = structuredClone(CHOREO_2025_2026_PROFILE);
    state.competitors = [];
    state.teams = [
      {
        id: entityId,
        name: "Alpha",
        club: "NANTES SL",
        status: "active",
        members: [
          {
            id: "alpha-1",
            lastName: "ROCHE",
            firstName: "Anna",
            license: null,
            role: "competitor",
            isCaptain: true,
          },
          {
            id: "alpha-2",
            lastName: "VIDAL",
            firstName: "Marc",
            license: null,
            role: "competitor",
            isCaptain: false,
          },
        ],
      },
    ];
    state.choreoProjects = {
      [entityId]: {
        title: "Alpha",
        phrases: alphaDeclaredPhrases.map(({ phraseIndex, classId }) => ({
          index: phraseIndex - 1,
          label: `Phrase ${phraseIndex}`,
          classification: classId as "simple" | "complex" | "advanced",
        })),
        announcedPerformanceMs: null,
        announcedOppositionMs: null,
        notes: null,
      },
    };
    state.passages = [
      {
        id: `p-run1-${entityId}`,
        run: "run1",
        entityId,
        order: 0,
        status: "done",
        startedAtMs: 1,
        endedAtMs: 2,
        recordedTimes: {
          durationMs: null,
          performanceMs: 252_000,
          oppositionMs: 155_000,
        },
        timePenaltySuggestion: [],
      },
    ];
    state.scoresheets = alphaChoreoSheets.map((sheet) => ({
      judgeSlotId: `judge-${sheet.judgeSlot}`,
      passageId: `p-run1-${entityId}`,
      status: "validated",
      validatedAtMs: 2,
      deductions: [],
      missedPasses: [],
      engagement: [],
      connections: [],
      phraseScores: sheet.n1.flatMap((phrase) =>
        Object.entries(phrase.values).map(([criterionId, value]) => ({
          phraseIndex: phrase.phraseIndex - 1,
          criterionId,
          value,
        })),
      ),
      missedPhrases: sheet.n1
        .filter(({ missed }) => missed)
        .map(({ phraseIndex }) => phraseIndex - 1),
      artistic: Object.entries(sheet.n2 ?? {}).map(([criterionId, value]) => ({
        criterionId,
        value,
      })),
    }));
    const votedPenalty = (
      id: string,
      reasonCode: string,
      count: number,
    ): PenaltyEntry => ({
      id,
      kind: "card",
      card:
        reasonCode === "greenCard"
          ? "green"
          : reasonCode === "accidentalContact"
            ? "yellow"
            : "red",
      penaltyId: null,
      entityId,
      passageId: `p-run1-${entityId}`,
      reasonCode,
      customLabel: null,
      customValue: null,
      count,
      status: "validated",
      origin: reasonCode === "greenCard" ? "vote" : "table",
      proposedAtMs: 1,
      resolvedAtMs: 2,
      note: null,
    });
    state.penalties = [
      votedPenalty("alpha-over", "overDurationCard", 2),
      votedPenalty("alpha-yellow", "accidentalContact", 1),
      votedPenalty("alpha-green", "greenCard", 1),
    ];
    const ballots = (yes: number) =>
      Object.fromEntries(
        Array.from({ length: 7 }, (_, index) => [
          `judge-${index + 1}`,
          index < yes ? "for" : "against",
        ]),
      ) as Record<string, "for" | "against">;
    state.votes = [
      {
        id: "vote-over",
        subject: { kind: "penalty", proposalId: "alpha-over" },
        openedBy: "president",
        openedAtMs: 1,
        electorate: Array.from(
          { length: 7 },
          (_, index) => `judge-${index + 1}`,
        ),
        ballots: ballots(5),
        status: "closed",
        closedReason: "president",
        result: "accepted",
        closedAtMs: 2,
      },
      {
        id: "vote-yellow",
        subject: { kind: "penalty", proposalId: "alpha-yellow" },
        openedBy: "president",
        openedAtMs: 1,
        electorate: Array.from(
          { length: 7 },
          (_, index) => `judge-${index + 1}`,
        ),
        ballots: ballots(4),
        status: "closed",
        closedReason: "president",
        result: "accepted",
        closedAtMs: 2,
      },
      {
        id: "vote-green",
        subject: { kind: "greenCard", passageId: `p-run1-${entityId}` },
        openedBy: "president",
        openedAtMs: 1,
        electorate: Array.from(
          { length: 7 },
          (_, index) => `judge-${index + 1}`,
        ),
        ballots: ballots(5),
        status: "closed",
        closedReason: "president",
        result: "accepted",
        closedAtMs: 2,
      },
    ];
    const result = computeCompetitionResults(state)[0]!.result;
    expect(result?.aggregatedJudgeScore).toBeCloseTo(23.82);
    expect(result?.excludedJudgeScores).toEqual([27.5, 20.9]);
    expect(result?.finalScore).toBeCloseTo(21.82);

    const addTeam = (
      id: string,
      name: string,
      declared: typeof alphaDeclaredPhrases,
      sheets: typeof alphaChoreoSheets,
    ): void => {
      state.teams.push({
        id,
        name,
        club: `${name.toUpperCase()} SL`,
        status: "active",
        members: [
          {
            id: `${id}-1`,
            lastName: name.toUpperCase(),
            firstName: "Capitaine",
            license: null,
            role: "competitor",
            isCaptain: true,
          },
          {
            id: `${id}-2`,
            lastName: name.toUpperCase(),
            firstName: "Partenaire",
            license: null,
            role: "competitor",
            isCaptain: false,
          },
        ],
      });
      state.choreoProjects[id] = {
        title: name,
        phrases: declared.map(({ phraseIndex, classId }) => ({
          index: phraseIndex - 1,
          label: `Phrase ${phraseIndex}`,
          classification: classId as "simple" | "complex" | "advanced",
        })),
        announcedPerformanceMs: null,
        announcedOppositionMs: null,
        notes: null,
      };
      state.passages.push({
        id: `p-run1-${id}`,
        run: "run1",
        entityId: id,
        order: state.passages.length,
        status: "done",
        startedAtMs: 1,
        endedAtMs: 2,
        recordedTimes: {
          durationMs: null,
          performanceMs: 200_000,
          oppositionMs: 130_000,
        },
        timePenaltySuggestion: [],
      });
      state.scoresheets.push(
        ...sheets.map((sheet) => ({
          judgeSlotId: `judge-${sheet.judgeSlot}`,
          passageId: `p-run1-${id}`,
          status: "validated" as const,
          validatedAtMs: 2,
          deductions: [],
          missedPasses: [],
          engagement: [],
          connections: [],
          phraseScores: sheet.n1.flatMap((phrase) =>
            Object.entries(phrase.values).map(([criterionId, value]) => ({
              phraseIndex: phrase.phraseIndex - 1,
              criterionId,
              value,
            })),
          ),
          missedPhrases: [],
          artistic: Object.entries(sheet.n2 ?? {}).map(
            ([criterionId, value]) => ({ criterionId, value }),
          ),
        })),
      );
    };
    const choreoSheet = (
      judgeSlot: number,
      phraseValues: number[][],
      n2: number[],
    ) => ({
      judgeSlot,
      validated: true,
      n1: phraseValues.map((values, index) => ({
        phraseIndex: index + 1,
        missed: false,
        values: {
          actions: values[0]!,
          movements: values[1]!,
          gesture: values[2]!,
        },
      })),
      n2: Object.fromEntries(
        ["story", "scenography", "stageSpace", "harmony", "acting"].map(
          (criterionId, index) => [criterionId, n2[index]!],
        ),
      ),
    });
    addTeam("team-beta", "Beta", betaDeclaredPhrases, betaChoreoSheets);
    addTeam(
      "team-golf",
      "Golf",
      [1, 2, 3, 4].map((phraseIndex) => ({
        phraseIndex,
        classId: "advanced",
      })),
      Array.from({ length: 7 }, (_, index) =>
        choreoSheet(
          index + 1,
          Array.from({ length: 4 }, () => [3, 2, 3]),
          [1.5, 1.5, 1.5, 1.25, 1.25],
        ),
      ),
    );
    addTeam(
      "team-hotel",
      "Hotel",
      [1, 2, 3, 4].map((phraseIndex) => ({
        phraseIndex,
        classId: "advanced",
      })),
      Array.from({ length: 7 }, (_, index) =>
        choreoSheet(
          index + 1,
          [
            [3, 2, 3],
            [3, 2, 3],
            [2, 2, 3],
            [2, 2, 3],
          ],
          [1.75, 1.75, 1.5, 1.5, 1.5],
        ),
      ),
    );
    const ranking = computeCompetitionRanking(state);
    expect(ranking.map(({ entityId, rank }) => ({ entityId, rank }))).toEqual([
      { entityId: "team-golf", rank: 1 },
      { entityId: "team-hotel", rank: 2 },
      { entityId: "team-beta", rank: 3 },
      { entityId, rank: 4 },
    ]);
    expect(ranking[0]?.tieBreak).toEqual({
      critere: "componentScore:n1",
      detail: "16,0 vs 15,0",
    });
    expect(ranking[1]?.tieBreak).toEqual(ranking[0]?.tieBreak);
    expect(ranking[2]?.finalScore).toBeCloseTo(21.924);
  });
});
