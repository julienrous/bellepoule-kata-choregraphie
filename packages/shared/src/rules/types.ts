export const RULES_PROFILE_SCHEMA_VERSION = 1 as const;

export type Mode = "kata" | "choreo";
export type CompetitionLevel = "regional" | "national";

export interface RulesProfile {
  schemaVersion: typeof RULES_PROFILE_SCHEMA_VERSION;
  id: string;
  name: string;
  season: string;
  mode: Mode;
  sourceRegulation: string;
  revision: number;
  builtin: boolean;
  /** Chemins des paramètres que l'organisateur peut adapter dans l'éditeur. */
  configurable: string[];
  categories: EventCategory[];
  units: UnitsRule;
  components: ScoringComponent[];
  judging: JudgingRule;
  combination: CombinationRule;
  fixedPenalties: FixedPenaltyDef[];
  cards: CardDef[];
  formulaPenalties: FormulaPenaltyDef[];
  bonuses: BonusDef[];
  vote: VoteRule;
  tieBreak: TieBreakCriterion[];
  rounding: RoundingRule;
}

export interface EventCategory {
  id: string;
  label: string;
  entity: EntityRule;
  timing: RunTiming[];
}

export type EntityRule =
  | { kind: "individual" }
  | {
      kind: "team";
      minCompetitors: number;
      maxCompetitors: number;
      requiresCaptain: boolean;
      singleClub: boolean;
      unscoredRoles: UnscoredRoleDef[];
    };

export interface UnscoredRoleDef {
  id: string;
  label: string;
  maxCount: number | null;
}

export interface RunTiming {
  runId: "run1" | "run2" | "performance";
  label: string;
  minSeconds: number | null;
  maxSeconds: number | null;
  slotSeconds: number | null;
  opposition: OppositionRule | null;
}

export interface OppositionRule {
  minPercentOfPerformance: number;
  countedFromCombatants: number;
  graceSeconds: number;
}

export type UnitsRule = FixedCellsRule | DeclaredPhrasesRule;

export interface FixedCellsRule {
  kind: "fixedCells";
  cells: CellDef[];
  cellValuePolicy:
    { kind: "equalShare"; totalPoints: number } | { kind: "explicit" };
  passValuePolicy: "equalSplit";
  connectionsAllowed: boolean;
}

export interface CellDef {
  id: string;
  label: string;
  form: string;
  passCount: number;
  value: number | null;
}

export interface DeclaredPhrasesRule {
  kind: "declaredPhrases";
  minPhrases: number | null;
  maxPhrases: number | null;
  classes: PhraseClassDef[];
  missedUnitPolicy: "scoreZero" | "excludeFromMean";
}

export interface PhraseClassDef {
  id: string;
  label: string;
  weight: number;
}

export type ScoringComponent =
  SubtractiveComponent | AdditiveGridComponent | PerUnitGridComponent;

export interface ComponentBase {
  id: string;
  label: string;
  runId: "run1" | "run2" | "performance";
  weight: number;
}

export interface SubtractiveComponent extends ComponentBase {
  kind: "subtractive";
  per: "cell";
  deductions: DeductionDef[];
  missedPassScoresZero: boolean;
  floorZeroPerUnit: boolean;
  maxOccurrencesPerPassPerCriterion: number | null;
}

export interface DeductionDef {
  id: string;
  label: string;
  value: number;
  rank: number;
}

export interface AdditiveGridComponent extends ComponentBase {
  kind: "additiveGrid";
  per: "cell" | "performance";
  criteria: CriterionDef[];
  optionalCriteria: OptionalCriterionDef[];
  normalization: "scaleToWeight" | "none";
}

export interface CriterionDef {
  id: string;
  label: string;
  max: number;
  input:
    | { kind: "integer"; min: number }
    | { kind: "step"; stepValue: number; min: number }
    | { kind: "levels"; levels: StepDef[] };
}

export interface StepDef {
  label: string;
  value: number;
}

export interface OptionalCriterionDef {
  id: string;
  label: string;
  levels: { label: string; value: number | null }[];
  appliesOnlyWhenDeclared: boolean;
  countsInMax: boolean; // False excludes it from normalization, but weight remains a cap.
}

export interface PerUnitGridComponent extends ComponentBase {
  kind: "perUnitGrid";
  per: "phrase";
  criteria: CriterionDef[];
  applyClassWeight: boolean;
  aggregate: "mean";
  coefficient: number;
}

export interface JudgingRule {
  jurySize: Record<CompetitionLevel, { min: number; max: number }>;
  aggregation: Record<CompetitionLevel, "mean" | "trimmedMean">;
  trimmedMeanMinJury: number;
  aggregationStage: "perComponent" | "onCombined";
}

export interface CombinationRule {
  formula: "weightedSum";
  combinedScaleMax: number;
  finalScale: { divideBy: number } | null;
  combinedFloorZero: boolean;
  finalFloorZero: boolean;
}

export interface FixedPenaltyDef {
  id: string;
  label: string;
  value: number;
  appliesTo: "combined" | "final";
  maxOccurrences: number | null;
  requiresVote: boolean;
}

export interface CardDef {
  id: string;
  color: "yellow" | "red" | "black";
  label: string;
  effect:
    | { kind: "points"; value: number }
    | { kind: "formula"; formulaPenaltyId: string }
    | { kind: "elimination" };
  appliesTo: "combined" | "final";
  requiresVote: boolean;
  enabled: boolean;
  maxOccurrences: number | null;
}

export interface FormulaPenaltyDef {
  id: string;
  label: string;
  input:
    "overDurationSeconds" | "underDurationSeconds" | "missingOppositionPercent";
  pointsPerUnit: number;
  unit:
    { kind: "startedSlice"; sliceSeconds: number } | { kind: "startedPercent" };
  cardColor: "red";
  appliesTo: "final";
  requiresVote: boolean;
}

export interface BonusDef {
  id: string;
  color: "green";
  label: string;
  value: number;
  appliesTo: "final";
  requiresVote: boolean;
  maxOccurrences: number;
}

export interface VoteRule {
  votedEvents: ("cards" | "fixedPenalties" | "formulaPenalties" | "bonuses")[];
  presidentVotes: boolean;
  majority: "strictOverHalf";
  exemptCardIds: string[];
}

export type TieBreakCriterion =
  | { kind: "noPenalty" }
  | { kind: "lowestPenaltyPoints" }
  | { kind: "hasBonus"; bonusId: string }
  | { kind: "componentScore"; componentId: string; aggregation: "mean" }
  | { kind: "juryDecision" };

export interface RoundingRule {
  intermediate: "none";
  displayDecimals: number;
  displayRounding: "halfUp";
  tieEpsilon: number;
}

export interface KataJudgeSheet {
  judgeSlot: number;
  run1: {
    cells: {
      cellId: string;
      passes: {
        passIndex: number;
        missed: boolean;
        deductions: DeductionEvent[];
      }[];
    }[];
  } | null;
  run2: {
    cells: { cellId: string; values: Record<string, number> }[];
    connections: { afterCellId: string; value: number | null }[];
  } | null;
  validated: boolean;
}

export interface DeductionEvent {
  deductionId: string;
}

export interface ChoreoJudgeSheet {
  judgeSlot: number;
  n1: {
    phraseIndex: number;
    values: Record<string, number>;
    missed: boolean;
  }[];
  n2: Record<string, number> | null;
  validated: boolean;
}

export type JudgeSheet = KataJudgeSheet | ChoreoJudgeSheet;

export interface PenaltyEvent {
  id: string;
  defId: string;
  customLabel: string | null;
  customValue: number | null;
  customColor?: "yellow" | "red" | "black" | null;
  measure: number | null;
  count?: number | null;
  vote: { yes: number; no: number } | null;
  eligibleVoterCount?: number | null;
  validatedByPresident: boolean;
}

export interface TimingMeasures {
  runId: string;
  performanceSeconds: number | null;
  oppositionSeconds: number | null;
}

export type CompetitorStatus =
  "ranked" | "eliminated" | "forfeit" | "withdrawn";

export interface DeclaredPhrase {
  phraseIndex: number;
  classId: string;
}

export interface ComputeOptions {
  declaredPhrases?: readonly DeclaredPhrase[];
  expectedJurySize?: number;
}

export type RulesEngineWarningCode =
  "jurySizeOutOfBounds" | "trimmedMeanFallback";

export type RulesEngineErrorCode =
  | "INVALID_PROFILE_CONFIGURATION"
  | "MODE_MISMATCH"
  | "CATEGORY_NOT_IN_PROFILE"
  | "NO_JUDGE_SHEETS"
  | "DUPLICATE_JUDGE_SLOT"
  | "SHEET_NOT_VALIDATED"
  | "INCOMPLETE_SHEET"
  | "MISSING_RUN"
  | "UNKNOWN_CELL"
  | "DUPLICATE_CELL"
  | "UNKNOWN_PASS"
  | "DUPLICATE_PASS"
  | "UNKNOWN_DEDUCTION"
  | "DEDUCTION_LIMIT_EXCEEDED"
  | "MISSING_CRITERION"
  | "UNKNOWN_CRITERION"
  | "VALUE_OUT_OF_RANGE"
  | "INVALID_STEP"
  | "MISSING_DECLARED_PHRASES"
  | "INVALID_PHRASE_COUNT"
  | "DUPLICATE_PHRASE"
  | "UNKNOWN_PHRASE"
  | "UNKNOWN_PHRASE_CLASS"
  | "MISSING_N2"
  | "INVALID_TIMING"
  | "UNKNOWN_PENALTY_DEFINITION"
  | "INVALID_PENALTY_EVENT"
  | "INVALID_CUSTOM_VALUE"
  | "INVALID_FORMULA_MEASURE"
  | "MISSING_JURY_DECISION";

export interface JudgeResult {
  judgeSlot: number;
  components: Record<string, number>;
  unitScores: Record<string, Record<string, number>>;
  combined: number;
}

export interface CompetitorResult {
  status: CompetitorStatus;
  warnings: RulesEngineWarningCode[];
  judgeResults: JudgeResult[];
  componentScores: Record<string, number>;
  aggregatedJudgeScore: number | null;
  excludedJudgeScores: number[];
  combinedBeforePenalties: number | null;
  combinedAfterFixedPenalties: number | null;
  finalBeforeFinalPenalties: number | null;
  finalScore: number | null;
  fixedPenaltyPoints: number; // Penalties on the combined scale, before finalScale.
  penaltyPoints: number; // Penalties already on the final scale.
  bonusPoints: number;
  appliedPenaltyEventIds: string[];
  appliedBonusIds: string[];
}

export interface RankingInput {
  entityId: string;
  result: CompetitorResult;
}

export type CompetitorStatuses = Readonly<Record<string, CompetitorStatus>>;

export type JuryDecisions = Readonly<Record<string, number>>;

export interface TieBreakReason {
  critere: string;
  detail: string;
}

export interface RankingEntry {
  entityId: string;
  rank: number | null;
  status: CompetitorStatus;
  finalScore: number | null;
  tieBreak: TieBreakReason | null;
}
