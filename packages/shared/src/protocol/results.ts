import {
  computeCompetitorResult,
  computeRanking,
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
    .map((entry) => ({
      id: entry.id,
      defId: entry.penaltyId ?? entry.reasonCode ?? "custom",
      customLabel: entry.customLabel,
      customValue: entry.customValue,
      customColor:
        entry.customLabel && entry.card !== "green" ? entry.card : null,
      measure: null,
      count: entry.count,
      vote: null,
      validatedByPresident: entry.status === "validated",
    }));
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
    if (state.info.mode !== "kata")
      return { entityId: entity.id, complete: false, result: null };
    const sheets = Array.from({ length: state.info.judgesCount }, (_, index) =>
      kataSheet(state, entity.id, index + 1),
    );
    if (sheets.some((sheet) => sheet === null))
      return { entityId: entity.id, complete: false, result: null };
    try {
      const result = computeCompetitorResult(
        profile,
        category,
        state.info.level,
        sheets as KataJudgeSheet[],
        penaltyEvents(state, entity.id),
        null,
        { expectedJurySize: state.info.judgesCount },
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
