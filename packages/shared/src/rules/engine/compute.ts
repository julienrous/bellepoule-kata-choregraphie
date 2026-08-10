import {
  choreoJudgeSheetSchema,
  computeOptionsSchema,
  kataJudgeSheetSchema,
  penaltyEventSchema,
  rulesProfileSchema,
  timingMeasuresSchema,
} from "../schemas.js";
import type {
  AdditiveGridComponent,
  ChoreoJudgeSheet,
  CompetitionLevel,
  CompetitorResult,
  ComputeOptions,
  CriterionDef,
  DeclaredPhrase,
  EventCategory,
  FormulaPenaltyDef,
  JudgeResult,
  JudgeSheet,
  KataJudgeSheet,
  PenaltyEvent,
  PerUnitGridComponent,
  RulesEngineWarningCode,
  RulesProfile,
  SubtractiveComponent,
  TimingMeasures,
} from "../types.js";
import { RulesEngineError } from "./errors.js";
import {
  aggregateJudgeScores,
  computeFormulaPenalty,
  isVoteApproved,
  mean,
} from "./math.js";

interface AppliedAdjustments {
  fixedPenaltyPoints: number;
  penaltyPoints: number;
  bonusPoints: number;
  eliminated: boolean;
  appliedPenaltyEventIds: string[];
  appliedBonusIds: string[];
}

function fail(
  code: ConstructorParameters<typeof RulesEngineError>[0],
  message: string,
): never {
  throw new RulesEngineError(code, message);
}

function assertUniqueJudgeSlots(sheets: readonly JudgeSheet[]): void {
  if (sheets.length === 0) {
    fail("NO_JUDGE_SHEETS", "Aucune feuille de juge n’a été fournie.");
  }
  const slots = new Set<number>();
  for (const sheet of sheets) {
    if (!Number.isInteger(sheet.judgeSlot) || sheet.judgeSlot <= 0) {
      fail("DUPLICATE_JUDGE_SLOT", "Un numéro de juge est invalide.");
    }
    if (slots.has(sheet.judgeSlot)) {
      fail("DUPLICATE_JUDGE_SLOT", "Un numéro de juge est présent deux fois.");
    }
    slots.add(sheet.judgeSlot);
  }
}

function isKataSheet(sheet: JudgeSheet): sheet is KataJudgeSheet {
  return "run1" in sheet;
}

function warningCodes(
  profile: RulesProfile,
  level: CompetitionLevel,
  sheets: readonly JudgeSheet[],
  options: ComputeOptions,
): RulesEngineWarningCode[] {
  const warnings: RulesEngineWarningCode[] = [];
  const jurySize = options.expectedJurySize ?? sheets.length;
  const bounds = profile.judging.jurySize[level];
  if (jurySize < bounds.min || jurySize > bounds.max) {
    warnings.push("jurySizeOutOfBounds");
  }
  return warnings;
}

function validateCriterionValue(criterion: CriterionDef, value: number): void {
  if (!Number.isFinite(value) || value > criterion.max) {
    fail("VALUE_OUT_OF_RANGE", "Une valeur est hors de son échelle.");
  }
  if (criterion.input.kind === "levels") {
    if (!criterion.input.levels.some((level) => level.value === value)) {
      fail("VALUE_OUT_OF_RANGE", "Une valeur est hors de son échelle.");
    }
    return;
  }
  if (value < criterion.input.min) {
    fail("VALUE_OUT_OF_RANGE", "Une valeur est hors de son échelle.");
  }
  if (criterion.input.kind === "integer" && !Number.isInteger(value)) {
    fail("INVALID_STEP", "Une valeur doit être un entier.");
  }
  if (criterion.input.kind === "step") {
    const stepCount = (value - criterion.input.min) / criterion.input.stepValue;
    if (Math.abs(stepCount - Math.round(stepCount)) > 1e-9) {
      fail("INVALID_STEP", "Une valeur ne respecte pas le pas de saisie.");
    }
  }
}

function criterionTotal(
  criteria: readonly CriterionDef[],
  values: Readonly<Record<string, number>>,
  acceptedCriterionIds: ReadonlySet<string> = new Set(
    criteria.map(({ id }) => id),
  ),
): number {
  for (const id of Object.keys(values)) {
    if (!acceptedCriterionIds.has(id)) {
      fail("UNKNOWN_CRITERION", "Un critère de notation est inconnu.");
    }
  }
  let total = 0;
  for (const criterion of criteria) {
    if (!Object.hasOwn(values, criterion.id)) {
      fail("MISSING_CRITERION", "Une valeur de critère est manquante.");
    }
    const value = values[criterion.id];
    validateCriterionValue(criterion, value!);
    total += value!;
  }
  return total;
}

function kataCellValues(profile: RulesProfile): Map<string, number> {
  if (profile.units.kind !== "fixedCells") {
    fail("MODE_MISMATCH", "Le profil kata ne définit pas de cellules fixes.");
  }
  const equalValue =
    profile.units.cellValuePolicy.kind === "equalShare"
      ? profile.units.cellValuePolicy.totalPoints / profile.units.cells.length
      : null;
  return new Map(
    profile.units.cells.map((cell) => {
      const value = equalValue ?? cell.value;
      if (value === null || !Number.isFinite(value) || value <= 0) {
        fail(
          "INVALID_PROFILE_CONFIGURATION",
          "Une cellule ne possède pas de valeur valide.",
        );
      }
      return [cell.id, value] as const;
    }),
  );
}

function scoreKataTechnical(
  profile: RulesProfile,
  component: SubtractiveComponent,
  sheet: KataJudgeSheet,
): { total: number; units: Record<string, number> } {
  if (profile.units.kind !== "fixedCells") {
    fail("MODE_MISMATCH", "Le profil kata ne définit pas de cellules fixes.");
  }
  if (sheet.run1 === null) {
    fail("MISSING_RUN", "Le premier passage kata est manquant.");
  }
  const definitions = new Map(
    profile.units.cells.map((cell) => [cell.id, cell]),
  );
  const submitted = new Map<string, (typeof sheet.run1.cells)[number]>();
  for (const cell of sheet.run1.cells) {
    if (!definitions.has(cell.cellId)) {
      fail("UNKNOWN_CELL", "Une cellule technique est inconnue.");
    }
    if (submitted.has(cell.cellId)) {
      fail("DUPLICATE_CELL", "Une cellule technique est présente deux fois.");
    }
    submitted.set(cell.cellId, cell);
  }
  const values = kataCellValues(profile);
  const deductions = new Map(
    component.deductions.map((item) => [item.id, item]),
  );
  const units = new Map<string, number>();
  for (const definition of profile.units.cells) {
    const cell = submitted.get(definition.id);
    if (cell === undefined) {
      fail("INCOMPLETE_SHEET", "Une cellule technique est absente.");
    }
    if (cell.passes.length !== definition.passCount) {
      fail(
        "INCOMPLETE_SHEET",
        "Le nombre de passes d’une cellule est incomplet.",
      );
    }
    const passIndexes = new Set<number>();
    const cellValue = values.get(definition.id)!;
    const passValue = cellValue / definition.passCount;
    let score = cellValue;
    for (const pass of cell.passes) {
      if (
        !Number.isInteger(pass.passIndex) ||
        pass.passIndex < 1 ||
        pass.passIndex > definition.passCount
      ) {
        fail("UNKNOWN_PASS", "Une passe est inconnue.");
      }
      if (passIndexes.has(pass.passIndex)) {
        fail("DUPLICATE_PASS", "Une passe est présente deux fois.");
      }
      passIndexes.add(pass.passIndex);
      if (pass.missed && component.missedPassScoresZero) {
        score -= passValue;
        continue;
      }
      const occurrenceCounts = new Map<string, number>();
      for (const event of pass.deductions) {
        const deduction = deductions.get(event.deductionId);
        if (deduction === undefined) {
          fail("UNKNOWN_DEDUCTION", "Un retrait technique est inconnu.");
        }
        const count = (occurrenceCounts.get(deduction.id) ?? 0) + 1;
        occurrenceCounts.set(deduction.id, count);
        if (
          component.maxOccurrencesPerPassPerCriterion !== null &&
          count > component.maxOccurrencesPerPassPerCriterion
        ) {
          fail(
            "DEDUCTION_LIMIT_EXCEEDED",
            "Un retrait dépasse son plafond par passe.",
          );
        }
        score += deduction.value;
      }
    }
    units.set(
      definition.id,
      component.floorZeroPerUnit ? Math.max(0, score) : score,
    );
  }
  return {
    total: [...units.values()].reduce((sum, value) => sum + value, 0),
    units: Object.fromEntries(units),
  };
}

function scoreKataEngagement(
  profile: RulesProfile,
  component: AdditiveGridComponent,
  sheet: KataJudgeSheet,
): { total: number; units: Record<string, number> } {
  if (profile.units.kind !== "fixedCells") {
    fail("MODE_MISMATCH", "Le profil kata ne définit pas de cellules fixes.");
  }
  if (sheet.run2 === null) {
    fail("MISSING_RUN", "Le second passage kata est manquant.");
  }
  const cellIds = new Set(profile.units.cells.map(({ id }) => id));
  const connectionAnchorIds = cellIds;
  const submitted = new Map<string, (typeof sheet.run2.cells)[number]>();
  for (const cell of sheet.run2.cells) {
    if (!cellIds.has(cell.cellId)) {
      fail("UNKNOWN_CELL", "Une cellule d’engagement est inconnue.");
    }
    if (submitted.has(cell.cellId)) {
      fail(
        "DUPLICATE_CELL",
        "Une cellule d’engagement est présente deux fois.",
      );
    }
    submitted.set(cell.cellId, cell);
  }
  const units = new Map<string, number>();
  const acceptedCriterionIds = new Set(
    profile.components.flatMap((candidate) =>
      candidate.kind === "additiveGrid" &&
      candidate.per === "cell" &&
      candidate.runId === "run2"
        ? candidate.criteria.map(({ id }) => id)
        : [],
    ),
  );
  let raw = 0;
  for (const cell of profile.units.cells) {
    const score = submitted.get(cell.id);
    if (score === undefined) {
      fail("INCOMPLETE_SHEET", "Une cellule d’engagement est absente.");
    }
    const cellTotal = criterionTotal(
      component.criteria,
      score.values,
      acceptedCriterionIds,
    );
    units.set(cell.id, cellTotal);
    raw += cellTotal;
  }
  const criterionMaximum = component.criteria.reduce(
    (sum, criterion) => sum + criterion.max,
    0,
  );
  let maximum = criterionMaximum * profile.units.cells.length;

  if (sheet.run2.connections.length > 0 && !profile.units.connectionsAllowed) {
    fail(
      "INVALID_PROFILE_CONFIGURATION",
      "Le profil n’autorise pas les connexions déclarées.",
    );
  }
  if (
    sheet.run2.connections.length > Math.max(0, profile.units.cells.length - 1)
  ) {
    fail(
      "INCOMPLETE_SHEET",
      "Le nombre de connexions dépasse les cellules disponibles.",
    );
  }
  const optional = component.optionalCriteria[0];
  if (component.optionalCriteria.length > 1) {
    fail(
      "INVALID_PROFILE_CONFIGURATION",
      "La feuille kata ne peut porter qu’un critère optionnel de connexion.",
    );
  }
  if (optional === undefined) {
    if (component.normalization === "none") {
      return { total: raw, units: Object.fromEntries(units) };
    }
    if (maximum <= 0) {
      fail(
        "INVALID_PROFILE_CONFIGURATION",
        "Le maximum de normalisation doit être positif.",
      );
    }
    return {
      total: Math.min(component.weight, (raw / maximum) * component.weight),
      units: Object.fromEntries(units),
    };
  }
  if (!optional.appliesOnlyWhenDeclared && !profile.units.connectionsAllowed) {
    fail(
      "INVALID_PROFILE_CONFIGURATION",
      "Un critère de connexion obligatoire exige que les connexions soient autorisées.",
    );
  }
  const numericLevels = optional.levels.flatMap(({ value }) =>
    value === null ? [] : [value],
  );
  const nullLevelAllowed = optional.levels.some(({ value }) => value === null);
  const connectionCells = new Set<string>();
  for (const connection of sheet.run2.connections) {
    if (!connectionAnchorIds.has(connection.afterCellId)) {
      fail("UNKNOWN_CELL", "Une connexion référence une cellule inconnue.");
    }
    if (connectionCells.has(connection.afterCellId)) {
      fail("DUPLICATE_CELL", "Une connexion est présente deux fois.");
    }
    connectionCells.add(connection.afterCellId);
    if (connection.value === null) {
      if (!nullLevelAllowed) {
        fail("VALUE_OUT_OF_RANGE", "Une connexion est hors de son échelle.");
      }
      continue;
    }
    if (!numericLevels.includes(connection.value)) {
      fail("VALUE_OUT_OF_RANGE", "Une connexion est hors de son échelle.");
    }
    raw += connection.value;
    if (optional.countsInMax) {
      maximum += Math.max(...numericLevels);
    }
  }
  if (!optional.appliesOnlyWhenDeclared) {
    const expectedConnections = Math.max(0, profile.units.cells.length - 1);
    if (connectionCells.size !== expectedConnections) {
      fail("INCOMPLETE_SHEET", "Une connexion d’engagement est absente.");
    }
  }
  if (component.normalization === "none") {
    return { total: raw, units: Object.fromEntries(units) };
  }
  if (maximum <= 0) {
    fail(
      "INVALID_PROFILE_CONFIGURATION",
      "Le maximum de normalisation doit être positif.",
    );
  }
  return {
    total: Math.min(component.weight, (raw / maximum) * component.weight),
    units: Object.fromEntries(units),
  };
}

function computeKataJudges(
  profile: RulesProfile,
  sheets: readonly KataJudgeSheet[],
): JudgeResult[] {
  return sheets.map((sheet) => {
    const components = new Map<string, number>();
    const unitScores = new Map<string, Record<string, number>>();
    for (const component of profile.components) {
      if (component.kind === "subtractive" && component.runId === "run1") {
        const score = scoreKataTechnical(profile, component, sheet);
        components.set(component.id, score.total);
        unitScores.set(component.id, score.units);
        continue;
      }
      if (
        component.kind === "additiveGrid" &&
        component.per === "cell" &&
        component.runId === "run2"
      ) {
        const score = scoreKataEngagement(profile, component, sheet);
        components.set(component.id, score.total);
        unitScores.set(component.id, score.units);
        continue;
      }
      fail(
        "INVALID_PROFILE_CONFIGURATION",
        "Une composante kata ne correspond à aucun passage compatible.",
      );
    }
    return {
      judgeSlot: sheet.judgeSlot,
      components: Object.fromEntries(components),
      unitScores: Object.fromEntries(unitScores),
      combined: [...components.values()].reduce((sum, value) => sum + value, 0),
    };
  });
}

function declaredPhraseMap(
  profile: RulesProfile,
  phrases: readonly DeclaredPhrase[] | undefined,
): Map<number, DeclaredPhrase> {
  if (profile.units.kind !== "declaredPhrases") {
    fail(
      "MODE_MISMATCH",
      "Le profil chorégraphique ne définit pas de phrases.",
    );
  }
  if (phrases === undefined || phrases.length === 0) {
    fail(
      "MISSING_DECLARED_PHRASES",
      "Les phrases déclarées sont nécessaires au calcul.",
    );
  }
  if (
    (profile.units.minPhrases !== null &&
      phrases.length < profile.units.minPhrases) ||
    (profile.units.maxPhrases !== null &&
      phrases.length > profile.units.maxPhrases)
  ) {
    fail("INVALID_PHRASE_COUNT", "Le nombre de phrases est hors bornes.");
  }
  const classes = new Set(profile.units.classes.map(({ id }) => id));
  const mapped = new Map<number, DeclaredPhrase>();
  for (const phrase of phrases) {
    if (!Number.isInteger(phrase.phraseIndex) || phrase.phraseIndex <= 0) {
      fail("UNKNOWN_PHRASE", "Un indice de phrase est invalide.");
    }
    if (mapped.has(phrase.phraseIndex)) {
      fail("DUPLICATE_PHRASE", "Une phrase est déclarée deux fois.");
    }
    if (!classes.has(phrase.classId)) {
      fail("UNKNOWN_PHRASE_CLASS", "Une classe de phrase est inconnue.");
    }
    mapped.set(phrase.phraseIndex, phrase);
  }
  for (let index = 1; index <= phrases.length; index += 1) {
    if (!mapped.has(index)) {
      fail(
        "INVALID_PHRASE_COUNT",
        "Les indices de phrase doivent être continus.",
      );
    }
  }
  return mapped;
}

function scoreChoreoN1(
  profile: RulesProfile,
  component: PerUnitGridComponent,
  sheet: ChoreoJudgeSheet,
  phrases: Map<number, DeclaredPhrase>,
): { total: number; units: Record<string, number> } {
  if (profile.units.kind !== "declaredPhrases") {
    fail(
      "MODE_MISMATCH",
      "Le profil chorégraphique ne définit pas de phrases.",
    );
  }
  const classes = new Map(profile.units.classes.map((item) => [item.id, item]));
  const submitted = new Map<number, (typeof sheet.n1)[number]>();
  for (const phrase of sheet.n1) {
    if (!phrases.has(phrase.phraseIndex)) {
      fail("UNKNOWN_PHRASE", "Une note référence une phrase inconnue.");
    }
    if (submitted.has(phrase.phraseIndex)) {
      fail("DUPLICATE_PHRASE", "Une phrase est notée deux fois.");
    }
    submitted.set(phrase.phraseIndex, phrase);
  }
  const weightedScores: number[] = [];
  const acceptedCriterionIds = new Set(
    profile.components.flatMap((candidate) =>
      candidate.kind === "perUnitGrid" && candidate.runId === "performance"
        ? candidate.criteria.map(({ id }) => id)
        : [],
    ),
  );
  const units = new Map<string, number>();
  for (const [phraseIndex, declared] of phrases) {
    const score = submitted.get(phraseIndex);
    if (score === undefined) {
      fail("INCOMPLETE_SHEET", "Une phrase déclarée n’est pas renseignée.");
    }
    let raw = 0;
    if (!score.missed) {
      raw = criterionTotal(
        component.criteria,
        score.values,
        acceptedCriterionIds,
      );
    }
    units.set(String(phraseIndex), raw);
    if (score.missed && profile.units.missedUnitPolicy === "excludeFromMean") {
      continue;
    }
    const phraseClass = classes.get(declared.classId);
    if (phraseClass === undefined) {
      fail("UNKNOWN_PHRASE_CLASS", "Une classe de phrase est inconnue.");
    }
    weightedScores.push(
      component.applyClassWeight ? raw * phraseClass.weight : raw,
    );
  }
  if (weightedScores.length === 0) {
    fail("INVALID_PHRASE_COUNT", "Aucune phrase ne peut être agrégée.");
  }
  return {
    total: mean(weightedScores) * component.coefficient,
    units: Object.fromEntries(units),
  };
}

function scoreChoreoN2(
  profile: RulesProfile,
  component: AdditiveGridComponent,
  sheet: ChoreoJudgeSheet,
): number {
  if (sheet.n2 === null) {
    fail("MISSING_N2", "La note artistique est manquante.");
  }
  const acceptedCriterionIds = new Set(
    profile.components.flatMap((candidate) =>
      candidate.kind === "additiveGrid" &&
      candidate.per === "performance" &&
      candidate.runId === "performance"
        ? candidate.criteria.map(({ id }) => id)
        : [],
    ),
  );
  const raw = criterionTotal(
    component.criteria,
    sheet.n2,
    acceptedCriterionIds,
  );
  if (component.normalization === "none") {
    return raw;
  }
  const maximum = component.criteria.reduce(
    (sum, criterion) => sum + criterion.max,
    0,
  );
  if (maximum <= 0) {
    fail(
      "INVALID_PROFILE_CONFIGURATION",
      "Le maximum artistique doit être strictement positif.",
    );
  }
  return (raw / maximum) * component.weight;
}

function computeChoreoJudges(
  profile: RulesProfile,
  sheets: readonly ChoreoJudgeSheet[],
  declaredPhrases: readonly DeclaredPhrase[] | undefined,
): JudgeResult[] {
  const phrases = declaredPhraseMap(profile, declaredPhrases);
  return sheets.map((sheet) => {
    const components = new Map<string, number>();
    const unitScores = new Map<string, Record<string, number>>();
    for (const component of profile.components) {
      if (
        component.kind === "perUnitGrid" &&
        component.runId === "performance"
      ) {
        const score = scoreChoreoN1(profile, component, sheet, phrases);
        components.set(component.id, score.total);
        unitScores.set(component.id, score.units);
        continue;
      }
      if (
        component.kind === "additiveGrid" &&
        component.per === "performance" &&
        component.runId === "performance"
      ) {
        components.set(component.id, scoreChoreoN2(profile, component, sheet));
        unitScores.set(component.id, {});
        continue;
      }
      fail(
        "INVALID_PROFILE_CONFIGURATION",
        "Une composante chorégraphique ne correspond pas à la performance.",
      );
    }
    return {
      judgeSlot: sheet.judgeSlot,
      components: Object.fromEntries(components),
      unitScores: Object.fromEntries(unitScores),
      combined: [...components.values()].reduce((sum, value) => sum + value, 0),
    };
  });
}

function eventVoteApproved(
  profile: RulesProfile,
  event: PenaltyEvent,
  requiresVote: boolean,
): boolean {
  if (!event.validatedByPresident) {
    return false;
  }
  if (!requiresVote) {
    return true;
  }
  if (event.vote === null) {
    return false;
  }
  const { no, yes } = event.vote;
  const electorate = event.eligibleVoterCount ?? yes + no;
  if (
    !Number.isInteger(yes) ||
    !Number.isInteger(no) ||
    yes < 0 ||
    no < 0 ||
    !Number.isInteger(electorate) ||
    electorate < yes + no
  ) {
    fail("INVALID_PENALTY_EVENT", "Le décompte de vote est invalide.");
  }
  return isVoteApproved(event.vote, electorate, profile.vote);
}

function familyRequiresVote(
  profile: RulesProfile,
  family: RulesProfile["vote"]["votedEvents"][number],
  definitionRequiresVote: boolean,
): boolean {
  return definitionRequiresVote && profile.vote.votedEvents.includes(family);
}

function timingMeasure(
  formula: FormulaPenaltyDef,
  category: EventCategory,
  timing: TimingMeasures | null,
): number {
  if (timing === null) {
    fail("INVALID_TIMING", "Une mesure chronométrique est nécessaire.");
  }
  const rule = category.timing.find(({ runId }) => runId === timing.runId);
  if (rule === undefined || timing.performanceSeconds === null) {
    fail(
      "INVALID_TIMING",
      "Le chronométrage ne correspond pas à la catégorie.",
    );
  }
  if (
    !Number.isFinite(timing.performanceSeconds) ||
    timing.performanceSeconds < 0
  ) {
    fail("INVALID_TIMING", "La durée de performance est invalide.");
  }
  if (formula.input === "overDurationSeconds") {
    return rule.maxSeconds === null
      ? 0
      : Math.max(0, timing.performanceSeconds - rule.maxSeconds);
  }
  if (formula.input === "underDurationSeconds") {
    return rule.minSeconds === null
      ? 0
      : Math.max(0, rule.minSeconds - timing.performanceSeconds);
  }
  if (rule.opposition === null) {
    return 0;
  }
  if (
    timing.performanceSeconds <= 0 ||
    timing.oppositionSeconds === null ||
    !Number.isFinite(timing.oppositionSeconds) ||
    timing.oppositionSeconds < 0 ||
    timing.oppositionSeconds > timing.performanceSeconds
  ) {
    fail("INVALID_TIMING", "Le temps d’opposition est invalide.");
  }
  const actualPercent =
    (timing.oppositionSeconds / timing.performanceSeconds) * 100;
  return Math.max(0, rule.opposition.minPercentOfPerformance - actualPercent);
}

function formulaPoints(
  formula: FormulaPenaltyDef,
  event: PenaltyEvent,
  category: EventCategory,
  timing: TimingMeasures | null,
): number {
  if (event.count !== undefined && event.count !== null) {
    if (!Number.isInteger(event.count) || event.count <= 0) {
      fail("INVALID_FORMULA_MEASURE", "Le décompte de pénalité est invalide.");
    }
    return event.count * formula.pointsPerUnit;
  }
  const measure = event.measure ?? timingMeasure(formula, category, timing);
  if (!Number.isFinite(measure) || measure < 0) {
    fail("INVALID_FORMULA_MEASURE", "La mesure de pénalité est invalide.");
  }
  return computeFormulaPenalty(formula, measure);
}

function allowedOccurrences(
  counts: Map<string, number>,
  id: string,
  maximum: number | null,
  requested: number,
): number {
  const current = counts.get(id) ?? 0;
  const allowed =
    maximum === null
      ? requested
      : Math.max(0, Math.min(requested, maximum - current));
  counts.set(id, current + requested);
  return allowed;
}

function applyAdjustments(
  profile: RulesProfile,
  category: EventCategory,
  events: readonly PenaltyEvent[],
  timing: TimingMeasures | null,
): AppliedAdjustments {
  const fixedDefinitions = new Map(
    profile.fixedPenalties.map((definition) => [definition.id, definition]),
  );
  const cardDefinitions = new Map(
    profile.cards.map((definition) => [definition.id, definition]),
  );
  const formulaDefinitions = new Map(
    profile.formulaPenalties.map((definition) => [definition.id, definition]),
  );
  const bonusDefinitions = new Map(
    profile.bonuses.map((definition) => [definition.id, definition]),
  );
  const occurrenceCounts = new Map<string, number>();
  const eventIds = new Set<string>();
  const appliedPenaltyEventIds: string[] = [];
  const appliedBonusIds: string[] = [];
  let fixedPenaltyPoints = 0;
  let penaltyPoints = 0;
  let bonusPoints = 0;
  let eliminated = false;

  const applyPoints = (points: number, target: "combined" | "final"): void => {
    if (target === "combined") {
      fixedPenaltyPoints += points;
    } else {
      penaltyPoints += points;
    }
  };

  for (const event of events) {
    if (eventIds.has(event.id)) {
      fail("INVALID_PENALTY_EVENT", "Un événement de sanction est dupliqué.");
    }
    eventIds.add(event.id);
    const requestedCount = event.count ?? 1;
    if (!Number.isInteger(requestedCount) || requestedCount <= 0) {
      fail("INVALID_PENALTY_EVENT", "Le nombre d’occurrences est invalide.");
    }

    if (event.defId === "custom") {
      if (
        !eventVoteApproved(
          profile,
          event,
          profile.vote.votedEvents.includes("cards"),
        )
      ) {
        continue;
      }
      if (event.customLabel === null || event.customLabel.trim() === "") {
        fail("INVALID_CUSTOM_VALUE", "La sanction personnalisée est invalide.");
      }
      if (event.customColor === "black") {
        if (event.customValue !== null) {
          fail(
            "INVALID_CUSTOM_VALUE",
            "Un carton noir personnalisé ne peut pas avoir de valeur.",
          );
        }
        eliminated = true;
        appliedPenaltyEventIds.push(event.id);
        continue;
      }
      const customValue = event.customValue;
      if (
        customValue === null ||
        !Number.isFinite(customValue) ||
        customValue >= 0
      ) {
        fail("INVALID_CUSTOM_VALUE", "La sanction personnalisée est invalide.");
      }
      penaltyPoints += customValue * requestedCount;
      appliedPenaltyEventIds.push(event.id);
      continue;
    }

    const fixed = fixedDefinitions.get(event.defId);
    if (fixed !== undefined) {
      if (
        !eventVoteApproved(
          profile,
          event,
          familyRequiresVote(profile, "fixedPenalties", fixed.requiresVote),
        )
      ) {
        continue;
      }
      const appliedCount = allowedOccurrences(
        occurrenceCounts,
        `fixed:${fixed.id}`,
        fixed.maxOccurrences,
        requestedCount,
      );
      if (appliedCount === 0) {
        continue;
      }
      applyPoints(fixed.value * appliedCount, fixed.appliesTo);
      appliedPenaltyEventIds.push(event.id);
      continue;
    }

    const card = cardDefinitions.get(event.defId);
    if (card !== undefined) {
      const requiresVote =
        familyRequiresVote(profile, "cards", card.requiresVote) &&
        !profile.vote.exemptCardIds.includes(card.id);
      if (!card.enabled || !eventVoteApproved(profile, event, requiresVote)) {
        continue;
      }
      const appliedCount = allowedOccurrences(
        occurrenceCounts,
        `card:${card.id}`,
        card.maxOccurrences,
        card.effect.kind === "points" ? requestedCount : 1,
      );
      if (appliedCount === 0) {
        continue;
      }
      if (card.effect.kind === "elimination") {
        eliminated = true;
      } else if (card.effect.kind === "points") {
        applyPoints(card.effect.value * appliedCount, card.appliesTo);
      } else {
        const formula = formulaDefinitions.get(card.effect.formulaPenaltyId);
        if (formula === undefined) {
          fail(
            "INVALID_PROFILE_CONFIGURATION",
            "Un carton référence une formule inconnue.",
          );
        }
        applyPoints(
          formulaPoints(formula, event, category, timing),
          card.appliesTo,
        );
      }
      appliedPenaltyEventIds.push(event.id);
      continue;
    }

    const formula = formulaDefinitions.get(event.defId);
    if (formula !== undefined) {
      if (
        !eventVoteApproved(
          profile,
          event,
          familyRequiresVote(profile, "formulaPenalties", formula.requiresVote),
        )
      ) {
        continue;
      }
      penaltyPoints += formulaPoints(formula, event, category, timing);
      appliedPenaltyEventIds.push(event.id);
      continue;
    }

    const bonus = bonusDefinitions.get(event.defId);
    if (bonus !== undefined) {
      if (
        !eventVoteApproved(
          profile,
          event,
          familyRequiresVote(profile, "bonuses", bonus.requiresVote),
        )
      ) {
        continue;
      }
      const appliedCount = allowedOccurrences(
        occurrenceCounts,
        `bonus:${bonus.id}`,
        bonus.maxOccurrences,
        requestedCount,
      );
      if (appliedCount === 0) {
        continue;
      }
      bonusPoints += bonus.value * appliedCount;
      appliedBonusIds.push(bonus.id);
      continue;
    }

    fail(
      "UNKNOWN_PENALTY_DEFINITION",
      "Une sanction référence une définition inconnue.",
    );
  }
  return {
    fixedPenaltyPoints,
    penaltyPoints,
    bonusPoints,
    eliminated,
    appliedPenaltyEventIds,
    appliedBonusIds,
  };
}

function componentMeans(
  judges: readonly JudgeResult[],
): Record<string, number> {
  const componentIds = Object.keys(judges[0]?.components ?? {});
  return Object.fromEntries(
    componentIds.map((id) => [
      id,
      mean(judges.map(({ components }) => components[id]!)),
    ]),
  );
}

function aggregateComponents(
  judges: readonly JudgeResult[],
  method: "mean" | "trimmedMean",
  trimmedMeanMinJury: number,
): {
  scores: Record<string, number>;
  warning: RulesEngineWarningCode | null;
} {
  const componentIds = Object.keys(judges[0]?.components ?? {});
  let warning: RulesEngineWarningCode | null = null;
  const scores = Object.fromEntries(
    componentIds.map((id) => {
      const aggregation = aggregateJudgeScores(
        judges.map(({ components }) => components[id]!),
        method,
        trimmedMeanMinJury,
      );
      warning ??= aggregation.warning;
      return [id, aggregation.score];
    }),
  );
  return { scores, warning };
}

export function computeCompetitorResult(
  inputProfile: RulesProfile,
  inputCategory: EventCategory,
  level: CompetitionLevel,
  sheets: readonly JudgeSheet[],
  penalties: readonly PenaltyEvent[],
  timing: TimingMeasures | null,
  options: ComputeOptions = {},
): CompetitorResult {
  const parsed = rulesProfileSchema.safeParse(inputProfile);
  if (!parsed.success) {
    fail(
      "INVALID_PROFILE_CONFIGURATION",
      "Le profil de règlement est invalide.",
    );
  }
  const profile = parsed.data as RulesProfile;
  if (!computeOptionsSchema.safeParse(options).success) {
    fail(
      "INVALID_PROFILE_CONFIGURATION",
      "Le contexte de calcul est invalide.",
    );
  }
  const category = profile.categories.find(({ id }) => id === inputCategory.id);
  if (category === undefined) {
    fail(
      "CATEGORY_NOT_IN_PROFILE",
      "La catégorie n’appartient pas au profil actif.",
    );
  }
  for (const event of penalties) {
    const parsedEvent = penaltyEventSchema.safeParse(event);
    if (!parsedEvent.success) {
      const eventRecord =
        typeof event === "object" && event !== null
          ? (event as unknown as Record<string, unknown>)
          : {};
      const isCustomCombination =
        eventRecord["defId"] === "custom" || eventRecord["customColor"] != null;
      fail(
        isCustomCombination ? "INVALID_CUSTOM_VALUE" : "INVALID_PENALTY_EVENT",
        "La structure d’une sanction est invalide.",
      );
    }
  }
  if (timing !== null) {
    if (
      !timingMeasuresSchema.safeParse(timing).success ||
      !category.timing.some(({ runId }) => runId === timing.runId)
    ) {
      fail("INVALID_TIMING", "La structure du chronométrage est invalide.");
    }
  }
  const warnings = warningCodes(profile, level, sheets, options);
  const adjustments = applyAdjustments(profile, category, penalties, timing);
  if (adjustments.eliminated) {
    return {
      status: "eliminated",
      warnings,
      judgeResults: [],
      componentScores: {},
      aggregatedJudgeScore: null,
      excludedJudgeScores: [],
      combinedBeforePenalties: null,
      combinedAfterFixedPenalties: null,
      finalBeforeFinalPenalties: null,
      finalScore: null,
      fixedPenaltyPoints: adjustments.fixedPenaltyPoints,
      penaltyPoints: adjustments.penaltyPoints,
      bonusPoints: adjustments.bonusPoints,
      appliedPenaltyEventIds: adjustments.appliedPenaltyEventIds,
      appliedBonusIds: adjustments.appliedBonusIds,
    };
  }
  assertUniqueJudgeSlots(sheets);
  for (const sheet of sheets) {
    if ((profile.mode === "kata") !== isKataSheet(sheet)) {
      fail("MODE_MISMATCH", "Une feuille ne correspond pas au mode du profil.");
    }
    const sheetSchema =
      profile.mode === "kata" ? kataJudgeSheetSchema : choreoJudgeSheetSchema;
    if (!sheetSchema.safeParse(sheet).success) {
      fail(
        "INCOMPLETE_SHEET",
        "La structure d’une feuille de juge est invalide.",
      );
    }
    if (!sheet.validated) {
      fail("SHEET_NOT_VALIDATED", "Une feuille de juge n’est pas validée.");
    }
  }
  const judgeResults =
    profile.mode === "kata"
      ? computeKataJudges(profile, sheets as readonly KataJudgeSheet[])
      : computeChoreoJudges(
          profile,
          sheets as readonly ChoreoJudgeSheet[],
          options.declaredPhrases,
        );
  let componentScores: Record<string, number>;
  let aggregatedJudgeScore: number | null = null;
  let excludedJudgeScores: number[] = [];
  let combinedBeforePenalties: number;

  if (profile.judging.aggregationStage === "perComponent") {
    const componentAggregation = aggregateComponents(
      judgeResults,
      profile.judging.aggregation[level],
      profile.judging.trimmedMeanMinJury,
    );
    componentScores = componentAggregation.scores;
    if (componentAggregation.warning !== null) {
      warnings.push(componentAggregation.warning);
    }
    combinedBeforePenalties = Object.values(componentScores).reduce(
      (sum, value) => sum + value,
      0,
    );
  } else {
    componentScores = componentMeans(judgeResults);
    const aggregation = aggregateJudgeScores(
      judgeResults.map(({ combined }) => combined),
      profile.judging.aggregation[level],
      profile.judging.trimmedMeanMinJury,
    );
    aggregatedJudgeScore = aggregation.score;
    excludedJudgeScores = aggregation.excluded;
    if (aggregation.warning !== null) {
      warnings.push(aggregation.warning);
    }
    combinedBeforePenalties = aggregation.score;
  }

  const combinedWithPenalties =
    combinedBeforePenalties + adjustments.fixedPenaltyPoints;
  const combinedAfterFixedPenalties = profile.combination.combinedFloorZero
    ? Math.max(0, combinedWithPenalties)
    : combinedWithPenalties;
  const finalBeforeFinalPenalties =
    profile.combination.finalScale === null
      ? combinedAfterFixedPenalties
      : combinedAfterFixedPenalties / profile.combination.finalScale.divideBy;
  const adjustedFinal =
    finalBeforeFinalPenalties +
    adjustments.penaltyPoints +
    adjustments.bonusPoints;
  const finalScore = profile.combination.finalFloorZero
    ? Math.max(0, adjustedFinal)
    : adjustedFinal;

  return {
    status: "ranked",
    warnings,
    judgeResults,
    componentScores,
    aggregatedJudgeScore,
    excludedJudgeScores,
    combinedBeforePenalties,
    combinedAfterFixedPenalties,
    finalBeforeFinalPenalties,
    finalScore,
    fixedPenaltyPoints: adjustments.fixedPenaltyPoints,
    penaltyPoints: adjustments.penaltyPoints,
    bonusPoints: adjustments.bonusPoints,
    appliedPenaltyEventIds: adjustments.appliedPenaltyEventIds,
    appliedBonusIds: adjustments.appliedBonusIds,
  };
}
