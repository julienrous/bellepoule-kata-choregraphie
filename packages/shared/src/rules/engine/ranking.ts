import type {
  CompetitorResult,
  CompetitorStatus,
  CompetitorStatuses,
  JuryDecisions,
  RankingEntry,
  RankingInput,
  RulesProfile,
  TieBreakCriterion,
  TieBreakReason,
} from "../types.js";
import { RulesEngineError } from "./errors.js";
import { areScoresTied, mean } from "./math.js";

interface RankedCandidate {
  entityId: string;
  result: CompetitorResult;
  inputIndex: number;
}

interface TieBreakComparison {
  order: number;
  reason: TieBreakReason | null;
}

const NON_RANKED_ORDER: Readonly<
  Record<Exclude<CompetitorStatus, "ranked">, number>
> = {
  withdrawn: 0,
  forfeit: 1,
  eliminated: 2,
};

function traceNumber(value: number): string {
  const normalized = Number.parseFloat(value.toPrecision(15));
  const rendered = normalized.toString();
  return (rendered.includes(".") ? rendered : `${rendered}.0`).replace(
    ".",
    ",",
  );
}

function finalScaleDivisor(profile: RulesProfile): number {
  return profile.combination.finalScale?.divideBy ?? 1;
}

function ownRecordValue<T>(
  record: Readonly<Record<string, T>>,
  key: string,
): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

function effectivePenaltyPoints(
  profile: RulesProfile,
  result: CompetitorResult,
): number {
  return (
    result.fixedPenaltyPoints / finalScaleDivisor(profile) +
    result.penaltyPoints
  );
}

function compareHigherValue(
  left: number,
  right: number,
  epsilon: number,
): number {
  if (areScoresTied(left, right, epsilon)) {
    return 0;
  }
  return left > right ? -1 : 1;
}

function compareCriterion(
  profile: RulesProfile,
  criterion: TieBreakCriterion,
  left: RankedCandidate,
  right: RankedCandidate,
  juryDecisions: JuryDecisions,
): TieBreakComparison {
  const epsilon = profile.rounding.tieEpsilon;

  if (criterion.kind === "noPenalty") {
    const leftHasNone =
      Math.abs(left.result.fixedPenaltyPoints) < epsilon &&
      Math.abs(left.result.penaltyPoints) < epsilon;
    const rightHasNone =
      Math.abs(right.result.fixedPenaltyPoints) < epsilon &&
      Math.abs(right.result.penaltyPoints) < epsilon;
    if (leftHasNone === rightHasNone) {
      return { order: 0, reason: null };
    }
    const leftWins = leftHasNone;
    return {
      order: leftWins ? -1 : 1,
      reason: {
        critere: "noPenalty",
        detail: "sans pénalité vs pénalisé",
      },
    };
  }

  if (criterion.kind === "lowestPenaltyPoints") {
    const leftPoints = effectivePenaltyPoints(profile, left.result);
    const rightPoints = effectivePenaltyPoints(profile, right.result);
    const order = compareHigherValue(leftPoints, rightPoints, epsilon);
    if (order === 0) {
      return { order, reason: null };
    }
    const winner = order < 0 ? leftPoints : rightPoints;
    const loser = order < 0 ? rightPoints : leftPoints;
    return {
      order,
      reason: {
        critere: "lowestPenaltyPoints",
        detail: `${traceNumber(winner)} vs ${traceNumber(loser)}`,
      },
    };
  }

  if (criterion.kind === "hasBonus") {
    const leftHasBonus = left.result.appliedBonusIds.includes(
      criterion.bonusId,
    );
    const rightHasBonus = right.result.appliedBonusIds.includes(
      criterion.bonusId,
    );
    if (leftHasBonus === rightHasBonus) {
      return { order: 0, reason: null };
    }
    return {
      order: leftHasBonus ? -1 : 1,
      reason: {
        critere: `hasBonus:${criterion.bonusId}`,
        detail: "oui vs non",
      },
    };
  }

  if (criterion.kind === "componentScore") {
    const leftValues = left.result.judgeResults.map(
      ({ components }) => components[criterion.componentId],
    );
    const rightValues = right.result.judgeResults.map(
      ({ components }) => components[criterion.componentId],
    );
    if (
      leftValues.length === 0 ||
      rightValues.length === 0 ||
      leftValues.some((value) => value === undefined) ||
      rightValues.some((value) => value === undefined)
    ) {
      return { order: 0, reason: null };
    }
    const leftScore = mean(leftValues as number[]);
    const rightScore = mean(rightValues as number[]);
    const order = compareHigherValue(leftScore, rightScore, epsilon);
    if (order === 0) {
      return { order, reason: null };
    }
    const winner = order < 0 ? leftScore : rightScore;
    const loser = order < 0 ? rightScore : leftScore;
    return {
      order,
      reason: {
        critere: `componentScore:${criterion.componentId}`,
        detail: `${traceNumber(winner)} vs ${traceNumber(loser)}`,
      },
    };
  }

  const leftPriority = ownRecordValue(juryDecisions, left.entityId);
  const rightPriority = ownRecordValue(juryDecisions, right.entityId);
  if (leftPriority === undefined && rightPriority === undefined) {
    return { order: 0, reason: null };
  }
  if (leftPriority === rightPriority) {
    return { order: 0, reason: null };
  }

  const leftWins =
    leftPriority !== undefined &&
    (rightPriority === undefined || leftPriority < rightPriority);
  const winner = leftWins ? leftPriority : rightPriority;
  const loser = leftWins ? rightPriority : leftPriority;
  return {
    order: leftWins ? -1 : 1,
    reason: {
      critere: "juryDecision",
      detail: `${winner?.toString() ?? "décidé"} vs ${loser?.toString() ?? "non décidé"}`,
    },
  };
}

function compareTieBreaks(
  profile: RulesProfile,
  left: RankedCandidate,
  right: RankedCandidate,
  juryDecisions: JuryDecisions,
): TieBreakComparison {
  for (const criterion of profile.tieBreak) {
    const comparison = compareCriterion(
      profile,
      criterion,
      left,
      right,
      juryDecisions,
    );
    if (comparison.order !== 0) {
      return comparison;
    }
  }
  return { order: 0, reason: null };
}

function effectiveStatus(
  candidate: RankingInput,
  statuses: CompetitorStatuses,
): CompetitorStatus {
  if (candidate.result.status === "eliminated") {
    return "eliminated";
  }
  return (
    ownRecordValue(statuses, candidate.entityId) ?? candidate.result.status
  );
}

export function computeRanking(
  profile: RulesProfile,
  results: readonly RankingInput[],
  statuses: CompetitorStatuses,
  juryDecisions: JuryDecisions,
): RankingEntry[] {
  const ranked: RankedCandidate[] = [];
  const nonRanked: {
    candidate: RankingInput;
    status: Exclude<CompetitorStatus, "ranked">;
    inputIndex: number;
  }[] = [];

  results.forEach((candidate, inputIndex) => {
    const status = effectiveStatus(candidate, statuses);
    if (status === "ranked") {
      if (
        candidate.result.finalScore === null ||
        !Number.isFinite(candidate.result.finalScore)
      ) {
        throw new RulesEngineError(
          "INVALID_PROFILE_CONFIGURATION",
          `Le résultat classé ${candidate.entityId} ne possède pas de note finale valide.`,
        );
      }
      ranked.push({ ...candidate, inputIndex });
      return;
    }
    nonRanked.push({ candidate, status, inputIndex });
  });

  ranked.sort((left, right) => {
    const leftScore = left.result.finalScore;
    const rightScore = right.result.finalScore;
    if (leftScore === null || rightScore === null) {
      return left.inputIndex - right.inputIndex;
    }
    if (!areScoresTied(leftScore, rightScore, profile.rounding.tieEpsilon)) {
      return leftScore > rightScore ? -1 : 1;
    }
    const tieBreak = compareTieBreaks(profile, left, right, juryDecisions);
    return tieBreak.order;
  });

  const reasons = new Map<string, TieBreakReason>();
  for (let index = 0; index < ranked.length - 1; index += 1) {
    const current = ranked[index];
    const next = ranked[index + 1];
    if (current === undefined || next === undefined) {
      continue;
    }
    const currentScore = current.result.finalScore;
    const nextScore = next.result.finalScore;
    if (
      currentScore === null ||
      nextScore === null ||
      !areScoresTied(currentScore, nextScore, profile.rounding.tieEpsilon)
    ) {
      continue;
    }
    const comparison = compareTieBreaks(profile, current, next, juryDecisions);
    if (comparison.order === 0) {
      throw new RulesEngineError(
        "MISSING_JURY_DECISION",
        "Une égalité doit être résolue par une décision du jury.",
      );
    }
    if (comparison.reason !== null) {
      if (!reasons.has(current.entityId)) {
        reasons.set(current.entityId, comparison.reason);
      }
      if (!reasons.has(next.entityId)) {
        reasons.set(next.entityId, comparison.reason);
      }
    }
  }

  nonRanked.sort(
    (left, right) =>
      NON_RANKED_ORDER[left.status] - NON_RANKED_ORDER[right.status] ||
      left.inputIndex - right.inputIndex,
  );

  return [
    ...ranked.map((candidate, index): RankingEntry => ({
      entityId: candidate.entityId,
      rank: index + 1,
      status: "ranked",
      finalScore: candidate.result.finalScore,
      tieBreak: reasons.get(candidate.entityId) ?? null,
    })),
    ...nonRanked.map(({ candidate, status }): RankingEntry => ({
      entityId: candidate.entityId,
      rank: null,
      status,
      finalScore: null,
      tieBreak: null,
    })),
  ];
}
