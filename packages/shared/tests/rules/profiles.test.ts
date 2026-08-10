import { describe, expect, test } from "vitest";

import {
  CHOREO_2025_2026_PROFILE,
  KATA_2025_2026_PROFILE,
  ProfileImportError,
  RULES_PROFILE_SCHEMA_VERSION,
  computeCompetitorResult,
  exportRulesProfile,
  importRulesProfile,
  rulesProfileSchema,
} from "../../src/rules/index.js";
import type { RulesProfile } from "../../src/rules/types.js";
import {
  alphaChoreoSheets,
  alphaDeclaredPhrases,
  alphaTiming,
  martinKataSheets,
  martinPenaltyEvents,
} from "../fixtures/canonical.js";
import {
  categoryById,
  cloneValue,
  expectClose,
  expectCloseArray,
  kataCompetitionProfile,
} from "./test-helpers.js";

describe("rules profiles", () => {
  test("G1-PROF-01 profile_roundtrip", () => {
    for (const profile of [KATA_2025_2026_PROFILE, CHOREO_2025_2026_PROFILE]) {
      const exported = exportRulesProfile(profile);
      expect(importRulesProfile(exported)).toEqual(profile);
      expect(exported).toBe(JSON.stringify(profile, null, 2));
    }
  });

  test("G1-PROF-02 builtin profiles match the published defaults", () => {
    const kata = KATA_2025_2026_PROFILE;
    expect(kata.name).toBe("Kata 2025-2026");
    expect(kata.builtin).toBe(true);
    expect(kata.units.kind).toBe("fixedCells");
    if (kata.units.kind !== "fixedCells") {
      throw new Error("Expected fixed kata cells.");
    }
    expect(kata.units.cells).toHaveLength(6);
    expect(kata.units.cellValuePolicy.kind).toBe("equalShare");
    if (kata.units.cellValuePolicy.kind !== "equalShare") {
      throw new Error("Expected equal-share kata cells.");
    }
    expectClose(kata.units.cellValuePolicy.totalPoints, 75);
    const technical = kata.components.find(({ id }) => id === "technical");
    expect(technical?.kind).toBe("subtractive");
    if (technical?.kind !== "subtractive") {
      throw new Error("Expected the kata technical component.");
    }
    expect(technical.deductions.map(({ id }) => id)).toEqual([
      "form",
      "bladePath",
      "posture",
      "coordination",
      "placement",
    ]);
    expectCloseArray(
      technical.deductions.map(({ value }) => value),
      [-1.5, -1, -0.5, -0.5, -0.25],
    );
    const missedSalute = kata.fixedPenalties.find(
      ({ id }) => id === "missedSalute",
    );
    const areaExit = kata.fixedPenalties.find(({ id }) => id === "areaExit");
    expectClose(missedSalute?.value ?? NaN, -10);
    expectClose(areaExit?.value ?? NaN, -5);
    expectClose(areaExit?.maxOccurrences ?? NaN, 3);
    const bladeGroundHit = kata.cards.find(({ id }) => id === "bladeGroundHit");
    expect(bladeGroundHit?.label).toBe("Sabre laser qui cogne au sol");
    expect(bladeGroundHit?.enabled).toBe(false);
    expectClose(kata.judging.jurySize.national.min, 3);
    expectClose(kata.judging.jurySize.national.max, 6);
    expectClose(kata.judging.jurySize.regional.min, 2);
    expectClose(kata.judging.jurySize.regional.max, 4);
    expectClose(kata.combination.finalScale?.divideBy ?? NaN, 5);

    const choreo = CHOREO_2025_2026_PROFILE;
    expect(choreo.name).toBe("Chorégraphie 2025-2026");
    expect(choreo.builtin).toBe(true);
    expect(choreo.units.kind).toBe("declaredPhrases");
    if (choreo.units.kind !== "declaredPhrases") {
      throw new Error("Expected declared choreography phrases.");
    }
    expectCloseArray(
      choreo.units.classes.map(({ weight }) => weight),
      [0.8, 0.9, 1],
    );
    const n1 = choreo.components.find(({ id }) => id === "n1");
    const n2 = choreo.components.find(({ id }) => id === "n2");
    expect(n1?.kind).toBe("perUnitGrid");
    expect(n2?.kind).toBe("additiveGrid");
    if (n1?.kind !== "perUnitGrid" || n2?.kind !== "additiveGrid") {
      throw new Error("Expected both choreography components.");
    }
    const n1Levels = n1.criteria.map(({ input }) =>
      input.kind === "levels" ? input.levels.map(({ value }) => value) : [],
    );
    expectCloseArray(n1Levels[0] ?? [], [1, 2, 3]);
    expectCloseArray(n1Levels[1] ?? [], [1, 2, 3]);
    expectCloseArray(n1Levels[2] ?? [], [2, 3, 4]);
    expect(n1.criteria.map(({ label }) => label)).toEqual([
      "Actions (offensives, défensives, contre-offensives, composées)",
      "Mouvements (déplacements)",
      "Gestuelle (sécuritaire, lisible, logique)",
    ]);
    for (const criterion of n2.criteria) {
      expect(criterion.input.kind).toBe("step");
      if (criterion.input.kind !== "step") {
        throw new Error("Expected quarter-point choreography criteria.");
      }
      expectClose(criterion.input.stepValue, 0.25);
    }
    expectClose(choreo.judging.jurySize.national.min, 6);
    expectClose(choreo.judging.jurySize.national.max, 8);
    expectClose(choreo.judging.jurySize.regional.min, 2);
    expectClose(choreo.judging.jurySize.regional.max, 4);
    expect(choreo.judging.aggregation).toEqual({
      national: "trimmedMean",
      regional: "mean",
    });
    const greenCard = choreo.bonuses.find(({ id }) => id === "greenCard");
    expectClose(greenCard?.value ?? NaN, 0.5);
    expectClose(greenCard?.maxOccurrences ?? NaN, 1);
    expect(
      choreo.configurable.includes("bonuses[greenCard].maxOccurrences"),
    ).toBe(true);
    expect(choreo.vote.votedEvents).toEqual([
      "cards",
      "formulaPenalties",
      "bonuses",
    ]);
    expect(choreo.vote.exemptCardIds).toEqual([]);
    expect(
      choreo.cards.find(({ id }) => id === "invalidClaim")?.requiresVote,
    ).toBe(true);
    const choreoCardLabels = Object.fromEntries(
      choreo.cards.map(({ id, label }) => [id, label]),
    );
    expect(choreoCardLabels["setupOvertime"]).toBe(
      "Dépassement du temps de montage/démontage",
    );
    expect(choreoCardLabels["accidentalExit"]).toBe(
      "Sortie involontaire, même partielle, de l’espace scénique pendant la phrase d’armes",
    );
    expect(choreoCardLabels["propExit"]).toBe(
      "Sortie non maîtrisée ou côté public d’un élément scénique ou d’une arme",
    );
    expect(choreoCardLabels["unsportsmanlike"]).toBe(
      "Faute contre l’esprit sportif, absence de salut",
    );
  });

  test("G1-PROF-03 schema version migration and future rejection", () => {
    const currentProfile = cloneValue(KATA_2025_2026_PROFILE);
    const futureProfile = {
      ...currentProfile,
      schemaVersion: RULES_PROFILE_SCHEMA_VERSION + 1,
    };
    expect(() => importRulesProfile(JSON.stringify(futureProfile))).toThrow(
      "Ce profil utilise une version de schéma plus récente que cette application.",
    );

    const legacyProfile = {
      ...currentProfile,
      schemaVersion: 0,
    };
    expect(importRulesProfile(JSON.stringify(legacyProfile))).toEqual(
      currentProfile,
    );

    const unknownKeyProfile = {
      ...currentProfile,
      unexpected: true,
    };
    expect(() => importRulesProfile(JSON.stringify(unknownKeyProfile))).toThrow(
      ProfileImportError,
    );
    expect(() => importRulesProfile(JSON.stringify(unknownKeyProfile))).toThrow(
      "Le profil de règlement est invalide.",
    );

    const invalidLevelProfile = cloneValue(CHOREO_2025_2026_PROFILE);
    const invalidN1 = invalidLevelProfile.components.find(
      ({ id }) => id === "n1",
    );
    if (invalidN1?.kind !== "perUnitGrid") {
      throw new Error("Expected the choreography N1 component.");
    }
    if (invalidN1.criteria[0]?.input.kind !== "levels") {
      throw new Error("Expected the first N1 level scale.");
    }
    invalidN1.criteria[0].input.levels[0]!.value = 99;
    expect(() =>
      importRulesProfile(JSON.stringify(invalidLevelProfile)),
    ).toThrow(ProfileImportError);

    const invalidRunProfile: RulesProfile = cloneValue(KATA_2025_2026_PROFILE);
    const invalidTechnical = invalidRunProfile.components.find(
      ({ id }) => id === "technical",
    );
    if (invalidTechnical?.kind !== "subtractive") {
      throw new Error("Expected the kata technical component.");
    }
    invalidTechnical.runId = "run2";
    expect(() => importRulesProfile(JSON.stringify(invalidRunProfile))).toThrow(
      ProfileImportError,
    );

    const independentlyConfiguredVoteProfile: RulesProfile = cloneValue(
      CHOREO_2025_2026_PROFILE,
    );
    independentlyConfiguredVoteProfile.vote.votedEvents = [
      "formulaPenalties",
      "bonuses",
    ];
    expect(
      importRulesProfile(JSON.stringify(independentlyConfiguredVoteProfile)),
    ).toEqual(independentlyConfiguredVoteProfile);

    const invalidBlackCardProfile: RulesProfile = cloneValue(
      KATA_2025_2026_PROFILE,
    );
    const invalidBlackCard = invalidBlackCardProfile.cards.find(
      ({ color }) => color === "black",
    );
    if (invalidBlackCard === undefined) {
      throw new Error("Expected a black card definition.");
    }
    invalidBlackCard.effect = { kind: "points", value: -1 };
    expect(rulesProfileSchema.safeParse(invalidBlackCardProfile).success).toBe(
      false,
    );

    const invalidFormulaCardProfile: RulesProfile = cloneValue(
      CHOREO_2025_2026_PROFILE,
    );
    const invalidFormulaCard = invalidFormulaCardProfile.cards.find(
      ({ id }) => id === "overDurationCard",
    );
    if (invalidFormulaCard === undefined) {
      throw new Error("Expected the choreography duration card.");
    }
    invalidFormulaCard.color = "yellow";
    expect(
      rulesProfileSchema.safeParse(invalidFormulaCardProfile).success,
    ).toBe(false);

    const invalidFormulaScaleProfile: RulesProfile = cloneValue(
      CHOREO_2025_2026_PROFILE,
    );
    const invalidFormulaScaleCard = invalidFormulaScaleProfile.cards.find(
      ({ id }) => id === "overDurationCard",
    );
    if (invalidFormulaScaleCard === undefined) {
      throw new Error("Expected the choreography duration card.");
    }
    invalidFormulaScaleCard.appliesTo = "combined";
    expect(
      rulesProfileSchema.safeParse(invalidFormulaScaleProfile).success,
    ).toBe(false);

    const duplicateSanctionIdProfile: RulesProfile = cloneValue(
      KATA_2025_2026_PROFILE,
    );
    duplicateSanctionIdProfile.cards[0]!.id =
      duplicateSanctionIdProfile.fixedPenalties[0]!.id;
    expect(
      rulesProfileSchema.safeParse(duplicateSanctionIdProfile).success,
    ).toBe(false);

    const reservedSanctionIdProfile: RulesProfile = cloneValue(
      KATA_2025_2026_PROFILE,
    );
    reservedSanctionIdProfile.fixedPenalties[0]!.id = "custom";
    expect(
      rulesProfileSchema.safeParse(reservedSanctionIdProfile).success,
    ).toBe(false);

    const missingJuryDecisionProfile: RulesProfile = cloneValue(
      KATA_2025_2026_PROFILE,
    );
    missingJuryDecisionProfile.tieBreak =
      missingJuryDecisionProfile.tieBreak.filter(
        ({ kind }) => kind !== "juryDecision",
      );
    expect(
      rulesProfileSchema.safeParse(missingJuryDecisionProfile).success,
    ).toBe(false);

    const misplacedJuryDecisionProfile: RulesProfile = cloneValue(
      KATA_2025_2026_PROFILE,
    );
    const misplacedJuryDecision = misplacedJuryDecisionProfile.tieBreak.pop();
    if (misplacedJuryDecision?.kind !== "juryDecision") {
      throw new Error("Expected the final jury decision criterion.");
    }
    misplacedJuryDecisionProfile.tieBreak.unshift(misplacedJuryDecision);
    expect(
      rulesProfileSchema.safeParse(misplacedJuryDecisionProfile).success,
    ).toBe(false);

    const duplicateJuryDecisionProfile: RulesProfile = cloneValue(
      KATA_2025_2026_PROFILE,
    );
    duplicateJuryDecisionProfile.tieBreak.push({ kind: "juryDecision" });
    expect(
      rulesProfileSchema.safeParse(duplicateJuryDecisionProfile).success,
    ).toBe(false);

    const ignoredOptionalCriterionProfile: RulesProfile = cloneValue(
      CHOREO_2025_2026_PROFILE,
    );
    const invalidN2 = ignoredOptionalCriterionProfile.components.find(
      ({ id }) => id === "n2",
    );
    if (invalidN2?.kind !== "additiveGrid") {
      throw new Error("Expected the choreography N2 component.");
    }
    invalidN2.optionalCriteria = [
      {
        id: "ignored",
        label: "Critère ignoré",
        levels: [{ label: "Un point", value: 1 }],
        appliesOnlyWhenDeclared: true,
        countsInMax: false,
      },
    ];
    expect(
      rulesProfileSchema.safeParse(ignoredOptionalCriterionProfile).success,
    ).toBe(false);

    const duplicateN1CriterionProfile: RulesProfile = cloneValue(
      CHOREO_2025_2026_PROFILE,
    );
    const duplicateN1Source = duplicateN1CriterionProfile.components.find(
      ({ id }) => id === "n1",
    );
    const duplicateN1Criterion =
      duplicateN1Source?.kind === "perUnitGrid"
        ? duplicateN1Source.criteria.find(({ id }) => id === "actions")
        : undefined;
    if (
      duplicateN1Source?.kind !== "perUnitGrid" ||
      duplicateN1Criterion === undefined
    ) {
      throw new Error("Expected the choreography N1 actions criterion.");
    }
    duplicateN1CriterionProfile.components.push({
      ...duplicateN1Source,
      id: "n1-shadow",
      label: "Note technique secondaire",
      weight: 3,
      criteria: [cloneValue(duplicateN1Criterion)],
      applyClassWeight: false,
      coefficient: 1,
    });
    duplicateN1CriterionProfile.combination.combinedScaleMax = 33;
    expect(
      rulesProfileSchema.safeParse(duplicateN1CriterionProfile).success,
    ).toBe(false);

    const duplicateN2CriterionProfile: RulesProfile = cloneValue(
      CHOREO_2025_2026_PROFILE,
    );
    const duplicateN2Source = duplicateN2CriterionProfile.components.find(
      ({ id }) => id === "n2",
    );
    const duplicateN2Criterion =
      duplicateN2Source?.kind === "additiveGrid"
        ? duplicateN2Source.criteria.find(({ id }) => id === "story")
        : undefined;
    if (
      duplicateN2Source?.kind !== "additiveGrid" ||
      duplicateN2Criterion === undefined
    ) {
      throw new Error("Expected the choreography N2 story criterion.");
    }
    duplicateN2CriterionProfile.components.push({
      ...duplicateN2Source,
      id: "n2-shadow",
      label: "Note artistique secondaire",
      weight: 2,
      criteria: [cloneValue(duplicateN2Criterion)],
      optionalCriteria: [],
      normalization: "none",
    });
    duplicateN2CriterionProfile.combination.combinedScaleMax = 32;
    expect(
      rulesProfileSchema.safeParse(duplicateN2CriterionProfile).success,
    ).toBe(false);

    const invalidIntegerDomainProfile: RulesProfile = cloneValue(
      KATA_2025_2026_PROFILE,
    );
    const invalidIntegerGrid = invalidIntegerDomainProfile.components.find(
      ({ id }) => id === "engagement",
    );
    const invalidIntegerCriterion =
      invalidIntegerGrid?.kind === "additiveGrid"
        ? invalidIntegerGrid.criteria.find(({ id }) => id === "fluidity")
        : undefined;
    if (invalidIntegerCriterion?.input.kind !== "integer") {
      throw new Error("Expected the integer fluidity criterion.");
    }
    invalidIntegerCriterion.input.min = 0.25;
    invalidIntegerCriterion.max = 0.5;
    expect(
      rulesProfileSchema.safeParse(invalidIntegerDomainProfile).success,
    ).toBe(false);

    const invalidStepDomainProfile: RulesProfile = cloneValue(
      CHOREO_2025_2026_PROFILE,
    );
    const invalidStepGrid = invalidStepDomainProfile.components.find(
      ({ id }) => id === "n2",
    );
    const invalidStepCriterion =
      invalidStepGrid?.kind === "additiveGrid"
        ? invalidStepGrid.criteria.find(({ id }) => id === "story")
        : undefined;
    if (invalidStepCriterion?.input.kind !== "step") {
      throw new Error("Expected the stepped story criterion.");
    }
    invalidStepCriterion.input.stepValue = 0.3;
    expect(rulesProfileSchema.safeParse(invalidStepDomainProfile).success).toBe(
      false,
    );

    const invalidLevelsDomainProfile: RulesProfile = cloneValue(
      CHOREO_2025_2026_PROFILE,
    );
    const invalidLevelsGrid = invalidLevelsDomainProfile.components.find(
      ({ id }) => id === "n1",
    );
    const invalidLevelsCriterion =
      invalidLevelsGrid?.kind === "perUnitGrid"
        ? invalidLevelsGrid.criteria.find(({ id }) => id === "actions")
        : undefined;
    if (invalidLevelsCriterion?.input.kind !== "levels") {
      throw new Error("Expected the actions level criterion.");
    }
    invalidLevelsCriterion.input.levels.pop();
    expect(
      rulesProfileSchema.safeParse(invalidLevelsDomainProfile).success,
    ).toBe(false);

    const invalidUnnormalizedProfile = kataCompetitionProfile(
      KATA_2025_2026_PROFILE,
    );
    const invalidUnnormalizedGrid = invalidUnnormalizedProfile.components.find(
      ({ id }) => id === "engagement",
    );
    if (invalidUnnormalizedGrid?.kind !== "additiveGrid") {
      throw new Error("Expected the kata engagement grid.");
    }
    invalidUnnormalizedGrid.normalization = "none";
    invalidUnnormalizedGrid.weight = 150;
    invalidUnnormalizedProfile.combination.combinedScaleMax = 225;
    expect(
      rulesProfileSchema.safeParse(invalidUnnormalizedProfile).success,
    ).toBe(false);

    const invalidCategoryEntityProfile: RulesProfile = cloneValue(
      CHOREO_2025_2026_PROFILE,
    );
    invalidCategoryEntityProfile.categories[0]!.entity = {
      kind: "individual",
    };
    expect(
      rulesProfileSchema.safeParse(invalidCategoryEntityProfile).success,
    ).toBe(false);

    const invalidOppositionPercentProfile: RulesProfile = cloneValue(
      CHOREO_2025_2026_PROFILE,
    );
    const invalidOppositionPercent =
      invalidOppositionPercentProfile.categories[0]!.timing[0]!.opposition;
    if (invalidOppositionPercent === null) {
      throw new Error("Expected the duel opposition rule.");
    }
    invalidOppositionPercent.minPercentOfPerformance = 101;
    expect(
      rulesProfileSchema.safeParse(invalidOppositionPercentProfile).success,
    ).toBe(false);

    const invalidCombatantThresholdProfile: RulesProfile = cloneValue(
      CHOREO_2025_2026_PROFILE,
    );
    const invalidCombatantThreshold =
      invalidCombatantThresholdProfile.categories[0]!.timing[0]!.opposition;
    if (invalidCombatantThreshold === null) {
      throw new Error("Expected the duel opposition rule.");
    }
    invalidCombatantThreshold.countedFromCombatants = 3;
    expect(
      rulesProfileSchema.safeParse(invalidCombatantThresholdProfile).success,
    ).toBe(false);

    const invalidSlotProfile: RulesProfile = cloneValue(
      CHOREO_2025_2026_PROFILE,
    );
    invalidSlotProfile.categories[0]!.timing[0]!.slotSeconds = 200;
    expect(rulesProfileSchema.safeParse(invalidSlotProfile).success).toBe(
      false,
    );

    const extraTimingProfile: RulesProfile = cloneValue(KATA_2025_2026_PROFILE);
    extraTimingProfile.categories[0]!.timing.push({
      ...cloneValue(extraTimingProfile.categories[0]!.timing[0]!),
      runId: "performance",
    });
    expect(rulesProfileSchema.safeParse(extraTimingProfile).success).toBe(
      false,
    );

    const orphanTimingProfile: RulesProfile = cloneValue(
      KATA_2025_2026_PROFILE,
    );
    if (orphanTimingProfile.units.kind !== "fixedCells") {
      throw new Error("Expected kata fixed cells.");
    }
    orphanTimingProfile.units.connectionsAllowed = false;
    orphanTimingProfile.components = orphanTimingProfile.components.filter(
      ({ runId }) => runId !== "run2",
    );
    orphanTimingProfile.combination.combinedScaleMax = 75;
    orphanTimingProfile.tieBreak = orphanTimingProfile.tieBreak.filter(
      (criterion) =>
        criterion.kind !== "componentScore" ||
        criterion.componentId !== "engagement",
    );
    expect(rulesProfileSchema.safeParse(orphanTimingProfile).success).toBe(
      false,
    );
  });

  test("G1-PROF-04 regulatory values come from the editable profile", () => {
    const profile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const technical = profile.components.find(({ id }) => id === "technical");
    if (technical?.kind !== "subtractive") {
      throw new Error("Expected the kata technical component.");
    }
    const form = technical.deductions.find(({ id }) => id === "form");
    if (form === undefined) {
      throw new Error("Expected the editable form deduction.");
    }
    form.value = -2;

    const result = computeCompetitorResult(
      profile,
      categoryById(profile, "dulon"),
      "national",
      martinKataSheets,
      martinPenaltyEvents,
      null,
    );
    expectClose(result.componentScores.technical ?? NaN, 67.5);
    expectClose(result.combinedBeforePenalties ?? NaN, 86.5625);
    expectClose(result.finalScore ?? NaN, 15.8125);
    const originalTechnical = KATA_2025_2026_PROFILE.components.find(
      ({ id }) => id === "technical",
    );
    if (originalTechnical?.kind !== "subtractive") {
      throw new Error("Expected the original kata technical component.");
    }
    expectClose(
      originalTechnical.deductions.find(({ id }) => id === "form")?.value ??
        NaN,
      -1.5,
    );

    const choreoProfile: RulesProfile = cloneValue(CHOREO_2025_2026_PROFILE);
    const n2 = choreoProfile.components.find(({ id }) => id === "n2");
    if (n2?.kind !== "additiveGrid") {
      throw new Error("Expected the choreography N2 component.");
    }
    n2.normalization = "scaleToWeight";
    n2.weight = 5;
    choreoProfile.combination.combinedScaleMax = 25;
    const normalized = computeCompetitorResult(
      choreoProfile,
      categoryById(choreoProfile, "duel"),
      "national",
      alphaChoreoSheets,
      [],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expectClose(normalized.aggregatedJudgeScore ?? NaN, 19.92);
    expectClose(normalized.finalScore ?? NaN, 19.92);

    const requiredConnectionsProfile = kataCompetitionProfile(
      KATA_2025_2026_PROFILE,
    );
    const requiredConnectionsGrid = requiredConnectionsProfile.components.find(
      ({ id }) => id === "engagement",
    );
    if (requiredConnectionsGrid?.kind !== "additiveGrid") {
      throw new Error("Expected the kata engagement grid.");
    }
    requiredConnectionsGrid.optionalCriteria[0]!.appliesOnlyWhenDeclared = false;
    expect(
      rulesProfileSchema.safeParse(requiredConnectionsProfile).success,
    ).toBe(true);
    const requiredConnectionsResult = computeCompetitorResult(
      requiredConnectionsProfile,
      categoryById(requiredConnectionsProfile, "dulon"),
      "national",
      martinKataSheets,
      [],
      null,
    );
    expectClose(requiredConnectionsResult.finalScore ?? NaN, 17.5125);

    const unnormalizedProfile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const unnormalizedGrid = unnormalizedProfile.components.find(
      ({ id }) => id === "engagement",
    );
    if (unnormalizedGrid?.kind !== "additiveGrid") {
      throw new Error("Expected the kata engagement grid.");
    }
    unnormalizedGrid.normalization = "none";
    unnormalizedGrid.weight = 160;
    unnormalizedProfile.combination.combinedScaleMax = 235;
    expect(rulesProfileSchema.safeParse(unnormalizedProfile).success).toBe(
      true,
    );
    const maximumEngagementSheets = cloneValue(martinKataSheets);
    for (const sheet of maximumEngagementSheets) {
      if (sheet.run2 === null) {
        throw new Error("Expected kata run 2.");
      }
      for (const cell of sheet.run2.cells) {
        cell.values = { fluidity: 10, focus: 5, interpretation: 10 };
      }
      for (const connection of sheet.run2.connections) {
        connection.value = 2;
      }
    }
    const unnormalizedResult = computeCompetitorResult(
      unnormalizedProfile,
      categoryById(unnormalizedProfile, "dulon"),
      "national",
      maximumEngagementSheets,
      [],
      null,
    );
    expectClose(unnormalizedResult.componentScores.engagement ?? NaN, 160);
    expectClose(unnormalizedResult.finalScore ?? NaN, 45.7);

    const splitProfile: RulesProfile = kataCompetitionProfile(
      KATA_2025_2026_PROFILE,
    );
    const splitOwner = splitProfile.components.find(
      ({ id }) => id === "engagement",
    );
    if (splitOwner?.kind !== "additiveGrid") {
      throw new Error("Expected the kata engagement component.");
    }
    const fluidity = splitOwner.criteria.find(({ id }) => id === "fluidity");
    if (fluidity === undefined) {
      throw new Error("Expected the fluidity criterion.");
    }
    const secondaryCriteria = splitOwner.criteria.filter(
      ({ id }) => id !== "fluidity",
    );
    splitOwner.criteria = [fluidity];
    splitOwner.weight = 10;
    splitProfile.components.push({
      ...splitOwner,
      id: "engagement-secondary",
      label: "Engagement secondaire",
      weight: 15,
      criteria: secondaryCriteria,
      optionalCriteria: [],
    });
    expect(rulesProfileSchema.safeParse(splitProfile).success).toBe(true);

    const splitResult = computeCompetitorResult(
      splitProfile,
      categoryById(splitProfile, "dulon"),
      "national",
      martinKataSheets,
      [],
      null,
    );
    expectCloseArray(
      splitResult.judgeResults.map(
        ({ components }) => components.engagement ?? NaN,
      ),
      [(55 / 70) * 10, (58 / 70) * 10, (48 / 70) * 10],
    );
    expectCloseArray(
      splitResult.judgeResults.map(
        ({ components }) => components["engagement-secondary"] ?? NaN,
      ),
      [(67 / 90) * 15, (72 / 90) * 15, (66 / 90) * 15],
    );
    expectClose(splitResult.finalScore ?? NaN, 17.511111111111113);

    const duplicateConnectionOwner: RulesProfile = cloneValue(splitProfile);
    const owner = duplicateConnectionOwner.components.find(
      ({ id }) => id === "engagement",
    );
    const secondary = duplicateConnectionOwner.components.find(
      ({ id }) => id === "engagement-secondary",
    );
    if (owner?.kind !== "additiveGrid" || secondary?.kind !== "additiveGrid") {
      throw new Error("Expected both split kata grids.");
    }
    secondary.optionalCriteria = cloneValue(owner.optionalCriteria);
    expect(rulesProfileSchema.safeParse(duplicateConnectionOwner).success).toBe(
      false,
    );

    const duplicateCriterionOwner: RulesProfile = cloneValue(splitProfile);
    const duplicateSecondary = duplicateCriterionOwner.components.find(
      ({ id }) => id === "engagement-secondary",
    );
    if (duplicateSecondary?.kind !== "additiveGrid") {
      throw new Error("Expected the secondary kata grid.");
    }
    duplicateSecondary.criteria[0]!.id = "fluidity";
    expect(rulesProfileSchema.safeParse(duplicateCriterionOwner).success).toBe(
      false,
    );

    const specialIdProfile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const specialTechnical = specialIdProfile.components.find(
      ({ id }) => id === "technical",
    );
    const specialTieBreak = specialIdProfile.tieBreak.find(
      (criterion) =>
        criterion.kind === "componentScore" &&
        criterion.componentId === "technical",
    );
    if (
      specialTechnical?.kind !== "subtractive" ||
      specialTieBreak?.kind !== "componentScore"
    ) {
      throw new Error("Expected the kata technical component and tie-break.");
    }
    specialTechnical.id = "__proto__";
    specialTieBreak.componentId = "__proto__";
    expect(rulesProfileSchema.safeParse(specialIdProfile).success).toBe(true);
    const specialIdResult = computeCompetitorResult(
      specialIdProfile,
      categoryById(specialIdProfile, "dulon"),
      "national",
      martinKataSheets,
      [],
      null,
    );
    expect(Object.hasOwn(specialIdResult.componentScores, "__proto__")).toBe(
      true,
    );
    expectClose(specialIdResult.componentScores["__proto__"] ?? NaN, 68.5);
    for (const judge of specialIdResult.judgeResults) {
      expect(Object.hasOwn(judge.components, "__proto__")).toBe(true);
      expect(Object.hasOwn(judge.unitScores, "__proto__")).toBe(true);
    }
    expectClose(specialIdResult.finalScore ?? NaN, 17.5125);
  });
});
