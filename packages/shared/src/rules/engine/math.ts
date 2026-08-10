import type {
  FormulaPenaltyDef,
  PenaltyEvent,
  RoundingRule,
  RulesEngineWarningCode,
  VoteRule,
} from "../types.js";
import { RulesEngineError } from "./errors.js";

export interface JudgeScoreAggregation {
  score: number;
  excluded: number[];
  warning: RulesEngineWarningCode | null;
}

function assertFiniteValues(values: readonly number[]): void {
  if (values.some((value) => !Number.isFinite(value))) {
    throw new RulesEngineError(
      "INVALID_PROFILE_CONFIGURATION",
      "Les valeurs à agréger doivent être des nombres finis.",
    );
  }
}

export function mean(values: readonly number[]): number {
  if (values.length === 0) {
    throw new RulesEngineError(
      "NO_JUDGE_SHEETS",
      "Au moins une note de juge est nécessaire.",
    );
  }
  assertFiniteValues(values);
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function aggregateJudgeScores(
  scores: readonly number[],
  method: "mean" | "trimmedMean",
  trimmedMeanMinJury: number,
): JudgeScoreAggregation {
  assertFiniteValues(scores);
  if (scores.length === 0) {
    throw new RulesEngineError(
      "NO_JUDGE_SHEETS",
      "Au moins une note de juge est nécessaire.",
    );
  }
  if (!Number.isInteger(trimmedMeanMinJury) || trimmedMeanMinJury < 1) {
    throw new RulesEngineError(
      "INVALID_PROFILE_CONFIGURATION",
      "Le seuil de moyenne tronquée doit être un entier strictement positif.",
    );
  }

  if (method === "mean") {
    return { score: mean(scores), excluded: [], warning: null };
  }

  if (scores.length < trimmedMeanMinJury) {
    return {
      score: mean(scores),
      excluded: [],
      warning: "trimmedMeanFallback",
    };
  }
  if (scores.length < 3) {
    throw new RulesEngineError(
      "INVALID_PROFILE_CONFIGURATION",
      "Une moyenne tronquée exige au moins trois notes.",
    );
  }

  const ordered = [...scores].sort((left, right) => left - right);
  const minimum = ordered[0];
  const maximum = ordered.at(-1);
  if (minimum === undefined || maximum === undefined) {
    throw new RulesEngineError(
      "NO_JUDGE_SHEETS",
      "Au moins une note de juge est nécessaire.",
    );
  }

  return {
    score: mean(ordered.slice(1, -1)),
    excluded: [maximum, minimum],
    warning: null,
  };
}

export function computeFormulaPenalty(
  definition: FormulaPenaltyDef,
  measure: number,
): number {
  if (!Number.isFinite(measure) || measure < 0) {
    throw new RulesEngineError(
      "INVALID_FORMULA_MEASURE",
      "La mesure d'une pénalité calculée doit être un nombre positif ou nul.",
    );
  }
  if (!Number.isFinite(definition.pointsPerUnit)) {
    throw new RulesEngineError(
      "INVALID_PROFILE_CONFIGURATION",
      "La valeur unitaire d'une pénalité calculée doit être finie.",
    );
  }

  let unitCount: number;
  if (definition.unit.kind === "startedSlice") {
    if (
      !Number.isFinite(definition.unit.sliceSeconds) ||
      definition.unit.sliceSeconds <= 0
    ) {
      throw new RulesEngineError(
        "INVALID_PROFILE_CONFIGURATION",
        "La durée d'une tranche entamée doit être strictement positive.",
      );
    }
    unitCount = Math.ceil(measure / definition.unit.sliceSeconds);
  } else {
    unitCount = Math.ceil(measure);
  }

  return unitCount === 0 ? 0 : unitCount * definition.pointsPerUnit;
}

export function isVoteApproved(
  vote: NonNullable<PenaltyEvent["vote"]>,
  eligibleVoterCount: number,
  voteRule: VoteRule,
): boolean {
  if (
    voteRule.majority !== "strictOverHalf" ||
    !Number.isInteger(eligibleVoterCount) ||
    eligibleVoterCount <= 0 ||
    !Number.isInteger(vote.yes) ||
    !Number.isInteger(vote.no) ||
    vote.yes < 0 ||
    vote.no < 0 ||
    vote.yes + vote.no > eligibleVoterCount
  ) {
    return false;
  }

  return vote.yes > Math.floor(eligibleVoterCount / 2);
}

export function areScoresTied(
  left: number,
  right: number,
  epsilon: number,
): boolean {
  return (
    Number.isFinite(left) &&
    Number.isFinite(right) &&
    Number.isFinite(epsilon) &&
    epsilon > 0 &&
    Math.abs(left - right) < epsilon
  );
}

export function formatScore(score: number, rounding: RoundingRule): string {
  if (!Number.isFinite(score)) {
    throw new RulesEngineError(
      "INVALID_PROFILE_CONFIGURATION",
      "La note à afficher doit être un nombre fini.",
    );
  }
  if (
    !Number.isInteger(rounding.displayDecimals) ||
    rounding.displayDecimals < 0 ||
    rounding.displayDecimals > 20
  ) {
    throw new RulesEngineError(
      "INVALID_PROFILE_CONFIGURATION",
      "Le nombre de décimales d'affichage est invalide.",
    );
  }

  const scale = 10 ** rounding.displayDecimals;
  const scaledMagnitude = Math.abs(score) * scale;
  const floatingPointTolerance =
    Number.EPSILON * Math.max(1, scaledMagnitude) * 2;
  const roundedUnits = Math.floor(
    scaledMagnitude + 0.5 + floatingPointTolerance,
  );
  const roundedMagnitude = roundedUnits / scale;
  const sign = score < 0 && roundedUnits !== 0 ? "-" : "";

  return `${sign}${roundedMagnitude.toFixed(rounding.displayDecimals)}`.replace(
    ".",
    ",",
  );
}
