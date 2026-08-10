import {
  computeCompetitorResult,
  computeRanking,
  type ChoreoJudgeSheet,
  type CompetitorResult,
  type CompetitorStatus,
  type KataJudgeSheet,
  type PenaltyEvent,
  type RankingEntry,
} from "../rules/index.js";
import type { CompetitionState, Scoresheet } from "./state.js";

export interface CompetitionComputedResult {
  entityId: string;
  complete: boolean;
  result: CompetitorResult | null;
}

function judgeNumber(slotId: string): number | null {
  const match = /^judge-(\d+)$/.exec(slotId);
  return match ? Number(match[1]) : null;
}

function statusForEngine(
  status: CompetitionState["competitors"][number]["status"],
): CompetitorStatus {
  return status === "active" ? "ranked" : status;
}

function penaltyEvents(
  state: CompetitionState,
  entityId: string,
): PenaltyEvent[] {
  return state.penalties
    .filter((entry) => entry.entityId === entityId)
    .map((entry) => {
      const vote = state.votes.find(({ subject }) =>
        subject.kind === "penalty"
          ? subject.proposalId === entry.id
          : entry.reasonCode === "greenCard" &&
            subject.passageId === entry.passageId,
      );
      const choices = Object.values(vote?.ballots ?? {});
      return {
        id: entry.id,
        defId: entry.penaltyId ?? entry.reasonCode ?? "custom",
        customLabel: entry.customLabel,
        customValue: entry.customValue,
        customColor:
          entry.customLabel && entry.card !== "green" ? entry.card : null,
        measure: null,
        count: entry.count,
        vote: vote
          ? {
              yes: choices.filter((choice) => choice === "for").length,
              no: choices.filter((choice) => choice === "against").length,
            }
          : null,
        eligibleVoterCount: vote?.electorate.length ?? null,
        validatedByPresident: entry.status === "validated",
      };
    });
}

function choreoSheet(
  state: CompetitionState,
  entityId: string,
  slot: number,
): ChoreoJudgeSheet | null {
  const source = state.scoresheets.find(
    ({ judgeSlotId, passageId }) =>
      judgeSlotId === `judge-${slot}` && passageId === `p-run1-${entityId}`,
  );
  if (!source || source.status !== "validated") return null;
  const project = state.choreoProjects[entityId];
  if (!project) return null;
  return {
    judgeSlot: slot,
    validated: true,
    n1: project.phrases.map((phrase) => ({
      phraseIndex: phrase.index + 1,
      missed: source.missedPhrases.includes(phrase.index),
      values: Object.fromEntries(
        source.phraseScores
          .filter(({ phraseIndex }) => phraseIndex === phrase.index)
          .map(({ criterionId, value }) => [criterionId, value]),
      ),
    })),
    n2: Object.fromEntries(
      source.artistic.map(({ criterionId, value }) => [criterionId, value]),
    ),
  };
}

function kataSheet(
  state: CompetitionState,
  entityId: string,
  slot: number,
): KataJudgeSheet | null {
  const run1 = state.scoresheets.find(
    ({ judgeSlotId, passageId }) =>
      judgeSlotId === `judge-${slot}` && passageId === `p-run1-${entityId}`,
  );
  const run2 = state.scoresheets.find(
    ({ judgeSlotId, passageId }) =>
      judgeSlotId === `judge-${slot}` && passageId === `p-run2-${entityId}`,
  );
  if (
    !run1 ||
    !run2 ||
    run1.status !== "validated" ||
    run2.status !== "validated"
  )
    return null;
  const profile = state.rulesProfile;
  if (!profile || profile.units.kind !== "fixedCells") return null;
  const cellOrder =
    state.cellOrders[entityId] ?? profile.units.cells.map(({ id }) => id);
  const cells = cellOrder.map((cellId) =>
    profile.units.kind === "fixedCells"
      ? profile.units.cells.find((cell) => cell.id === cellId)!
      : neverCell(),
  );
  return {
    judgeSlot: slot,
    validated: true,
    run1: {
      cells: cells.map((cell) => ({
        cellId: cell.id,
        passes: Array.from({ length: cell.passCount }, (_, index) => ({
          passIndex: index + 1,
          missed: run1.missedPasses.some(
            ({ cellId, passIndex }) =>
              cellId === cell.id && passIndex === index,
          ),
          deductions: run1.deductions
            .filter(
              ({ cellId, passIndex }) =>
                cellId === cell.id && passIndex === index,
            )
            .map(({ criterionId }) => ({ deductionId: criterionId })),
        })),
      })),
    },
    run2: {
      cells: cells.map((cell) => ({
        cellId: cell.id,
        values: Object.fromEntries(
          run2.engagement
            .filter(({ cellId }) => cellId === cell.id)
            .map(({ criterionId, value }) => [criterionId, value]),
        ),
      })),
      connections: (state.declaredConnections[entityId] ?? []).map(
        (afterCellId) => ({
          afterCellId,
          value:
            run2.connections.find(({ cellId }) => cellId === afterCellId)
              ?.value === "not-evaluated"
              ? null
              : ((run2.connections.find(({ cellId }) => cellId === afterCellId)
                  ?.value as number | undefined) ?? null),
        }),
      ),
    },
  };
}

function neverCell(): never {
  throw new Error(
    "Le profil de règlement ne contient pas les cellules attendues.",
  );
}

function emptyResult(status: CompetitorStatus): CompetitorResult {
  return {
    status,
    warnings: [],
    judgeResults: [],
    componentScores: {},
    aggregatedJudgeScore: null,
    excludedJudgeScores: [],
    combinedBeforePenalties: null,
    combinedAfterFixedPenalties: null,
    finalBeforeFinalPenalties: null,
    finalScore: status === "ranked" ? 0 : null,
    fixedPenaltyPoints: 0,
    penaltyPoints: 0,
    bonusPoints: 0,
    appliedPenaltyEventIds: [],
    appliedBonusIds: [],
  };
}

export function computeCompetitionResults(
  state: CompetitionState,
): CompetitionComputedResult[] {
  const profile = state.rulesProfile;
  const category = profile?.categories.find(
    ({ id }) => id === state.info.category,
  );
  const entities = state.info.mode === "kata" ? state.competitors : state.teams;
  if (!profile || !category)
    return entities.map(({ id }) => ({
      entityId: id,
      complete: false,
      result: null,
    }));
  return entities.map((entity) => {
    if (entity.status !== "active") {
      return {
        entityId: entity.id,
        complete: true,
        result: emptyResult(statusForEngine(entity.status)),
      };
    }
    const sheets = Array.from({ length: state.info.judgesCount }, (_, index) =>
      state.info.mode === "kata"
        ? kataSheet(state, entity.id, index + 1)
        : choreoSheet(state, entity.id, index + 1),
    );
    if (sheets.some((sheet) => sheet === null))
      return { entityId: entity.id, complete: false, result: null };
    try {
      const result = computeCompetitorResult(
        profile,
        category,
        state.info.level,
        sheets as KataJudgeSheet[] | ChoreoJudgeSheet[],
        penaltyEvents(state, entity.id),
        state.info.mode === "choreo"
          ? {
              runId: "performance",
              performanceSeconds:
                state.passages.find(({ id }) => id === `p-run1-${entity.id}`)
                  ?.recordedTimes.performanceMs === null ||
                state.passages.find(({ id }) => id === `p-run1-${entity.id}`)
                  ?.recordedTimes.performanceMs === undefined
                  ? null
                  : state.passages.find(
                      ({ id }) => id === `p-run1-${entity.id}`,
                    )!.recordedTimes.performanceMs! / 1_000,
              oppositionSeconds:
                state.passages.find(({ id }) => id === `p-run1-${entity.id}`)
                  ?.recordedTimes.oppositionMs === null ||
                state.passages.find(({ id }) => id === `p-run1-${entity.id}`)
                  ?.recordedTimes.oppositionMs === undefined
                  ? null
                  : state.passages.find(
                      ({ id }) => id === `p-run1-${entity.id}`,
                    )!.recordedTimes.oppositionMs! / 1_000,
            }
          : null,
        {
          expectedJurySize: state.info.judgesCount,
          ...(state.info.mode === "choreo"
            ? {
                declaredPhrases: state.choreoProjects[entity.id]!.phrases.map(
                  ({ index, classification }) => ({
                    phraseIndex: index + 1,
                    classId: classification,
                  }),
                ),
              }
            : {}),
        },
      );
      return { entityId: entity.id, complete: true, result };
    } catch {
      return { entityId: entity.id, complete: false, result: null };
    }
  });
}

export function computeCompetitionRanking(
  state: CompetitionState,
): RankingEntry[] {
  const profile = state.rulesProfile;
  if (!profile) return [];
  const computed = computeCompetitionResults(state);
  const entities = state.info.mode === "kata" ? state.competitors : state.teams;
  const statuses = Object.fromEntries(
    entities.map((entity) => [entity.id, statusForEngine(entity.status)]),
  );
  return computeRanking(
    profile,
    computed
      .filter(({ complete, result }) => complete && result !== null)
      .map(({ entityId, result }) => ({ entityId, result: result! })),
    statuses,
    {},
  );
}

export function validatedSheetFor(
  state: CompetitionState,
  entityId: string,
  judgeSlotId: string,
  run: "run1" | "run2",
): Scoresheet | null {
  return (
    state.scoresheets.find(
      (sheet) =>
        sheet.judgeSlotId === judgeSlotId &&
        sheet.passageId === `p-${run}-${entityId}` &&
        sheet.status === "validated",
    ) ?? null
  );
}

export function availableJudgeSlots(state: CompetitionState): number[] {
  return state.slots
    .map(({ slotId }) => judgeNumber(slotId))
    .filter((slot): slot is number => slot !== null);
}
