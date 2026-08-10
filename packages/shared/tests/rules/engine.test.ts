import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, test } from "vitest";

import {
  CHOREO_2025_2026_PROFILE,
  KATA_2025_2026_PROFILE,
  RulesEngineError,
  aggregateJudgeScores,
  areScoresTied,
  computeCompetitorResult,
  computeFormulaPenalty,
  computeRanking,
  formatScore,
  isVoteApproved,
} from "../../src/rules/index.js";
import type {
  KataJudgeSheet,
  RulesEngineErrorCode,
  RulesProfile,
} from "../../src/rules/types.js";
import {
  alphaChoreoSheets,
  alphaDeclaredPhrases,
  alphaTiming,
  durandKataSheets,
  durandPenaltyEvents,
  gammaChoreoSheets,
  gammaDeclaredPhrases,
  gammaTiming,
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

function expectRulesError(
  operation: () => unknown,
  expectedCode: RulesEngineErrorCode,
): void {
  try {
    operation();
    throw new Error(`Expected rules error ${expectedCode}.`);
  } catch (error) {
    expect(error).toBeInstanceOf(RulesEngineError);
    expect((error as RulesEngineError).code).toBe(expectedCode);
  }
}

function deepFreeze<T>(value: T): T {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) {
    return value;
  }
  for (const nested of Object.values(value)) {
    deepFreeze(nested);
  }
  return Object.freeze(value);
}

describe("rules engine invariants", () => {
  test("G1-ENG-01 scoring bounds preserve negative engagement", () => {
    const kataProfile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const kataSheets = cloneValue(martinKataSheets);
    for (const sheet of kataSheets) {
      if (sheet.run2 === null) {
        throw new Error("The bound fixture requires kata run 2.");
      }
      for (const cell of sheet.run2.cells) {
        cell.values = { fluidity: 0, focus: 0, interpretation: 0 };
      }
      for (const connection of sheet.run2.connections) {
        connection.value = -1;
      }
    }
    const kata = computeCompetitorResult(
      kataProfile,
      categoryById(kataProfile, "dulon"),
      "national",
      kataSheets,
      [],
      null,
    );
    for (const judge of kata.judgeResults) {
      expect(judge.components.technical).toBeGreaterThanOrEqual(0);
      expect(judge.components.technical).toBeLessThanOrEqual(75);
      expect(judge.components.engagement).toBeLessThan(0);
      expect(judge.components.engagement).toBeLessThanOrEqual(25);
    }

    const reorderedSheets = cloneValue(martinKataSheets);
    for (const sheet of reorderedSheets) {
      const formerlyFirstAnchor = sheet.run2?.connections.find(
        ({ afterCellId }) => afterCellId === "cell1",
      );
      if (formerlyFirstAnchor === undefined) {
        throw new Error("Expected the canonical cell1 connection anchor.");
      }
      formerlyFirstAnchor.afterCellId = "cell6";
    }
    const canonicalOrder = computeCompetitorResult(
      kataProfile,
      categoryById(kataProfile, "dulon"),
      "national",
      martinKataSheets,
      [],
      null,
    );
    const competitorOrder = computeCompetitorResult(
      kataProfile,
      categoryById(kataProfile, "dulon"),
      "national",
      reorderedSheets,
      [],
      null,
    );
    expectCloseArray(
      competitorOrder.judgeResults.map(
        ({ components }) => components.engagement ?? NaN,
      ),
      canonicalOrder.judgeResults.map(
        ({ components }) => components.engagement ?? NaN,
      ),
    );

    const choreo = computeCompetitorResult(
      CHOREO_2025_2026_PROFILE,
      categoryById(CHOREO_2025_2026_PROFILE, "duel"),
      "national",
      alphaChoreoSheets,
      [],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    for (const judge of choreo.judgeResults) {
      for (const phraseRaw of Object.values(judge.unitScores.n1 ?? {})) {
        expect(phraseRaw).toBeGreaterThanOrEqual(0);
        expect(phraseRaw).toBeLessThanOrEqual(10);
      }
      expect(judge.components.n1).toBeGreaterThanOrEqual(0);
      expect(judge.components.n1).toBeLessThanOrEqual(20);
      expect(judge.components.n2).toBeGreaterThanOrEqual(0);
      expect(judge.components.n2).toBeLessThanOrEqual(10);
      expect(judge.combined).toBeGreaterThanOrEqual(0);
      expect(judge.combined).toBeLessThanOrEqual(30);
    }
  });

  test("G1-ENG-02 typed refusals and non-blocking jury warning", () => {
    const kataProfile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const kataCategory = categoryById(kataProfile, "dulon");
    const invalidSheet = cloneValue(martinKataSheets);
    invalidSheet[0]!.validated = false;
    expectRulesError(
      () =>
        computeCompetitorResult(
          kataProfile,
          kataCategory,
          "national",
          invalidSheet,
          [],
          null,
        ),
      "SHEET_NOT_VALIDATED",
    );

    const unknownCell = cloneValue(martinKataSheets);
    unknownCell[0]!.run1!.cells[0]!.cellId = "unknown-cell";
    expectRulesError(
      () =>
        computeCompetitorResult(
          kataProfile,
          kataCategory,
          "national",
          unknownCell,
          [],
          null,
        ),
      "UNKNOWN_CELL",
    );

    const invalidEngagement = cloneValue(martinKataSheets);
    invalidEngagement[0]!.run2!.cells[0]!.values.fluidity = 11;
    expectRulesError(
      () =>
        computeCompetitorResult(
          kataProfile,
          kataCategory,
          "national",
          invalidEngagement,
          [],
          null,
        ),
      "VALUE_OUT_OF_RANGE",
    );

    const inheritedCriterion = cloneValue(martinKataSheets);
    const inheritedValues = inheritedCriterion[0]!.run2!.cells[0]!.values;
    const inheritedFluidity = inheritedValues.fluidity;
    delete inheritedValues.fluidity;
    Object.setPrototypeOf(inheritedValues, {
      fluidity: inheritedFluidity,
    });
    expect(Object.hasOwn(inheritedValues, "fluidity")).toBe(false);
    expectRulesError(
      () =>
        computeCompetitorResult(
          kataProfile,
          kataCategory,
          "national",
          inheritedCriterion,
          [],
          null,
        ),
      "MISSING_CRITERION",
    );

    const choreoCategory = categoryById(CHOREO_2025_2026_PROFILE, "duel");
    const unknownPhrase = cloneValue(alphaChoreoSheets);
    unknownPhrase[0]!.n1[0]!.phraseIndex = 999;
    expectRulesError(
      () =>
        computeCompetitorResult(
          CHOREO_2025_2026_PROFILE,
          choreoCategory,
          "national",
          unknownPhrase,
          [],
          alphaTiming,
          { declaredPhrases: alphaDeclaredPhrases },
        ),
      "UNKNOWN_PHRASE",
    );

    const invalidStep = cloneValue(alphaChoreoSheets);
    invalidStep[0]!.n2!.story = 1.3;
    expectRulesError(
      () =>
        computeCompetitorResult(
          CHOREO_2025_2026_PROFILE,
          choreoCategory,
          "national",
          invalidStep,
          [],
          alphaTiming,
          { declaredPhrases: alphaDeclaredPhrases },
        ),
      "INVALID_STEP",
    );

    const invalidOppositionTiming = {
      ...alphaTiming,
      oppositionSeconds: (alphaTiming.performanceSeconds ?? 0) + 1,
    };
    expectRulesError(
      () =>
        computeCompetitorResult(
          CHOREO_2025_2026_PROFILE,
          choreoCategory,
          "national",
          alphaChoreoSheets,
          [],
          invalidOppositionTiming,
          { declaredPhrases: alphaDeclaredPhrases },
        ),
      "INVALID_TIMING",
    );

    expectRulesError(
      () =>
        computeCompetitorResult(
          CHOREO_2025_2026_PROFILE,
          choreoCategory,
          "national",
          alphaChoreoSheets,
          [],
          { ...alphaTiming, runId: "unknown" },
          { declaredPhrases: alphaDeclaredPhrases },
        ),
      "INVALID_TIMING",
    );

    expectRulesError(
      () =>
        computeCompetitorResult(
          CHOREO_2025_2026_PROFILE,
          choreoCategory,
          "national",
          alphaChoreoSheets,
          [],
          {
            ...alphaTiming,
            performanceSeconds: null,
          },
          { declaredPhrases: alphaDeclaredPhrases },
        ),
      "INVALID_TIMING",
    );

    expectRulesError(
      () =>
        computeCompetitorResult(
          CHOREO_2025_2026_PROFILE,
          choreoCategory,
          "national",
          alphaChoreoSheets,
          [
            {
              customLabel: null,
              customValue: -9,
              defId: "invalidClaim",
              eligibleVoterCount: 7,
              id: "invalid-catalog-value-override",
              measure: null,
              validatedByPresident: true,
              vote: { yes: 4, no: 3 },
            },
          ],
          alphaTiming,
          { declaredPhrases: alphaDeclaredPhrases },
        ),
      "INVALID_PENALTY_EVENT",
    );

    const sevenSheets: KataJudgeSheet[] = Array.from(
      { length: 7 },
      (_, index) => ({
        ...cloneValue(martinKataSheets[index % martinKataSheets.length]!),
        judgeSlot: index + 1,
      }),
    );
    const outOfBounds = computeCompetitorResult(
      kataProfile,
      kataCategory,
      "national",
      sevenSheets,
      [],
      null,
      { expectedJurySize: 7 },
    );
    expect(outOfBounds.warnings).toEqual(["jurySizeOutOfBounds"]);
    expect(outOfBounds.finalScore).not.toBeNull();
  });

  test("G1-ENG-03 result and ranking are bit-for-bit idempotent", () => {
    const profile = deepFreeze(kataCompetitionProfile(KATA_2025_2026_PROFILE));
    const category = categoryById(profile, "dulon");
    const sheets = deepFreeze(cloneValue(martinKataSheets));
    const penalties = deepFreeze(cloneValue(martinPenaltyEvents));
    const first = computeCompetitorResult(
      profile,
      category,
      "national",
      sheets,
      penalties,
      null,
    );
    const second = computeCompetitorResult(
      profile,
      category,
      "national",
      sheets,
      penalties,
      null,
    );
    expect(second).toEqual(first);

    const results = deepFreeze([
      { entityId: "martin-a", result: first },
      { entityId: "martin-b", result: second },
    ]);
    const statuses = deepFreeze({
      "martin-a": "ranked",
      "martin-b": "ranked",
    } as const);
    expectRulesError(
      () => computeRanking(profile, results, statuses, {}),
      "MISSING_JURY_DECISION",
    );
    const juryDecisions = deepFreeze({ "martin-a": 1, "martin-b": 2 });
    const rankingA = computeRanking(profile, results, statuses, juryDecisions);
    const rankingB = computeRanking(profile, results, statuses, juryDecisions);
    expect(rankingB).toEqual(rankingA);

    const engineDirectory = fileURLToPath(
      new URL("../../src/rules/engine/", import.meta.url),
    );
    const engineSource = readdirSync(engineDirectory)
      .filter((name) => name.endsWith(".ts"))
      .map((name) => readFileSync(`${engineDirectory}/${name}`, "utf8"))
      .join("\n");
    for (const forbiddenIo of [
      'from "node:',
      "Date.now(",
      "new Date(",
      "Math.random(",
      "fetch(",
    ]) {
      expect(engineSource).not.toContain(forbiddenIo);
    }
    for (const regulatoryId of [
      '"technical"',
      '"engagement"',
      '"n1"',
      '"n2"',
      '"areaExit"',
      '"invalidClaim"',
      '"greenCard"',
    ]) {
      expect(engineSource).not.toContain(regulatoryId);
    }
  });

  test("G1-ENG-04 display rounding and tie epsilon", () => {
    const rounding = KATA_2025_2026_PROFILE.rounding;
    expect(formatScore(16.125, rounding)).toBe("16,13");
    expect(formatScore(14.1, rounding)).toBe("14,10");
    expect(formatScore(21.924, rounding)).toBe("21,92");
    expect(areScoresTied(20, 20 + 0.5e-9, rounding.tieEpsilon)).toBe(true);
    expect(areScoresTied(20, 20 + 1e-9, rounding.tieEpsilon)).toBe(false);

    const profile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const result = computeCompetitorResult(
      profile,
      categoryById(profile, "dulon"),
      "national",
      martinKataSheets,
      martinPenaltyEvents,
      null,
    );
    expectClose(result.componentScores.engagement ?? NaN, 19.0625);

    const withinEpsilon = cloneValue(result);
    withinEpsilon.finalScore = (result.finalScore ?? 0) + 0.5e-9;
    const withinRanking = computeRanking(
      profile,
      [
        { entityId: "jury-preferred", result },
        { entityId: "within-epsilon", result: withinEpsilon },
      ],
      { "jury-preferred": "ranked", "within-epsilon": "ranked" },
      { "jury-preferred": 1, "within-epsilon": 2 },
    );
    expect(withinRanking.map(({ entityId }) => entityId)).toEqual([
      "jury-preferred",
      "within-epsilon",
    ]);

    const atEpsilon = cloneValue(result);
    atEpsilon.finalScore = (result.finalScore ?? 0) + 1e-9;
    const boundaryRanking = computeRanking(
      profile,
      [
        { entityId: "jury-preferred", result },
        { entityId: "at-epsilon", result: atEpsilon },
      ],
      { "at-epsilon": "ranked", "jury-preferred": "ranked" },
      { "at-epsilon": 2, "jury-preferred": 1 },
    );
    expect(boundaryRanking.map(({ entityId }) => entityId)).toEqual([
      "at-epsilon",
      "jury-preferred",
    ]);
  });

  test("G1-ENG-05 started formula slices and percents", () => {
    const formulas = new Map(
      CHOREO_2025_2026_PROFILE.formulaPenalties.map((formula) => [
        formula.id,
        formula,
      ]),
    );
    const overDuration = formulas.get("overDuration");
    const underDuration = formulas.get("underDuration");
    const missingOpposition = formulas.get("missingOpposition");
    if (
      overDuration === undefined ||
      underDuration === undefined ||
      missingOpposition === undefined
    ) {
      throw new Error("The choreography formula fixtures are incomplete.");
    }
    expectCloseArray(
      [0, 1, 10, 11, 12, 21].map((measure) =>
        computeFormulaPenalty(overDuration, measure),
      ),
      [0, -1, -1, -2, -2, -3],
    );
    expectCloseArray(
      [0, 1, 10, 11, 12, 21].map((measure) =>
        computeFormulaPenalty(underDuration, measure),
      ),
      [0, -1, -1, -2, -2, -3],
    );
    expectCloseArray(
      [0, 0.3, 4].map((measure) =>
        computeFormulaPenalty(missingOpposition, measure),
      ),
      [0, -1, -4],
    );

    const category = categoryById(CHOREO_2025_2026_PROFILE, "duel");
    const baseline = computeCompetitorResult(
      CHOREO_2025_2026_PROFILE,
      category,
      "national",
      alphaChoreoSheets,
      [],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    const snapshotted = computeCompetitorResult(
      CHOREO_2025_2026_PROFILE,
      category,
      "national",
      alphaChoreoSheets,
      [
        {
          count: 3,
          customLabel: null,
          customValue: null,
          defId: "overDurationCard",
          eligibleVoterCount: 7,
          id: "formula-count-snapshot",
          measure: 1,
          validatedByPresident: true,
          vote: { no: 3, yes: 4 },
        },
      ],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expectClose(snapshotted.penaltyPoints, -3);
    expectClose(
      snapshotted.finalScore ?? NaN,
      (baseline.finalScore ?? NaN) - 3,
    );
    expect(snapshotted.appliedPenaltyEventIds).toEqual([
      "formula-count-snapshot",
    ]);
  });

  test("G1-ENG-06 strict majority excludes ties", () => {
    const voteRule = CHOREO_2025_2026_PROFILE.vote;
    expect(isVoteApproved({ no: 3, yes: 4 }, 7, voteRule)).toBe(true);
    expect(isVoteApproved({ no: 4, yes: 3 }, 7, voteRule)).toBe(false);
    expect(isVoteApproved({ no: 2, yes: 2 }, 4, voteRule)).toBe(false);

    const category = categoryById(CHOREO_2025_2026_PROFILE, "duel");
    const baseline = computeCompetitorResult(
      CHOREO_2025_2026_PROFILE,
      category,
      "national",
      alphaChoreoSheets,
      [],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    const invalidClaim = {
      customLabel: null,
      customValue: null,
      defId: "invalidClaim",
      eligibleVoterCount: 7,
      id: "invalid-claim-vote",
      measure: null,
      validatedByPresident: true,
    } as const;
    const withoutVote = computeCompetitorResult(
      CHOREO_2025_2026_PROFILE,
      category,
      "national",
      alphaChoreoSheets,
      [{ ...invalidClaim, vote: null }],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    const withVote = computeCompetitorResult(
      CHOREO_2025_2026_PROFILE,
      category,
      "national",
      alphaChoreoSheets,
      [{ ...invalidClaim, vote: { no: 3, yes: 4 } }],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expectClose(withoutVote.finalScore ?? NaN, baseline.finalScore ?? NaN);
    expectClose(withVote.finalScore ?? NaN, (baseline.finalScore ?? NaN) - 1);

    const exemptProfile: RulesProfile = cloneValue(CHOREO_2025_2026_PROFILE);
    exemptProfile.vote.exemptCardIds = ["invalidClaim"];
    const exemptWithoutVote = computeCompetitorResult(
      exemptProfile,
      categoryById(exemptProfile, "duel"),
      "national",
      alphaChoreoSheets,
      [{ ...invalidClaim, vote: null }],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expectClose(
      exemptWithoutVote.finalScore ?? NaN,
      (baseline.finalScore ?? NaN) - 1,
    );
    expect(exemptWithoutVote.appliedPenaltyEventIds).toEqual([
      "invalid-claim-vote",
    ]);

    const customWithVote = computeCompetitorResult(
      CHOREO_2025_2026_PROFILE,
      category,
      "national",
      alphaChoreoSheets,
      [
        {
          customLabel: "Hors sujet",
          customValue: -2,
          defId: "custom",
          eligibleVoterCount: 7,
          id: "custom-vote",
          measure: null,
          validatedByPresident: true,
          vote: { no: 3, yes: 4 },
        },
      ],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expectClose(
      customWithVote.finalScore ?? NaN,
      (baseline.finalScore ?? NaN) - 2,
    );

    const customYellowWithoutVote = computeCompetitorResult(
      CHOREO_2025_2026_PROFILE,
      category,
      "national",
      alphaChoreoSheets,
      [
        {
          customColor: "yellow",
          customLabel: "Avertissement personnalisé",
          customValue: -1,
          defId: "custom",
          eligibleVoterCount: 7,
          id: "custom-yellow-without-vote",
          measure: null,
          validatedByPresident: true,
          vote: null,
        },
      ],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expectClose(
      customYellowWithoutVote.finalScore ?? NaN,
      baseline.finalScore ?? NaN,
    );
    expect(customYellowWithoutVote.appliedPenaltyEventIds).toEqual([]);

    const unvalidatedCustomRed = computeCompetitorResult(
      CHOREO_2025_2026_PROFILE,
      category,
      "national",
      alphaChoreoSheets,
      [
        {
          customColor: "red",
          customLabel: "Sanction personnalisée",
          customValue: -2,
          defId: "custom",
          eligibleVoterCount: 7,
          id: "custom-red-unvalidated",
          measure: null,
          validatedByPresident: false,
          vote: { no: 3, yes: 4 },
        },
      ],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expectClose(
      unvalidatedCustomRed.finalScore ?? NaN,
      baseline.finalScore ?? NaN,
    );
    expect(unvalidatedCustomRed.appliedPenaltyEventIds).toEqual([]);

    const coloredCustomPoints = computeCompetitorResult(
      CHOREO_2025_2026_PROFILE,
      category,
      "national",
      alphaChoreoSheets,
      [
        {
          customColor: "yellow",
          customLabel: "Avertissement personnalisé",
          customValue: -1,
          defId: "custom",
          eligibleVoterCount: 7,
          id: "custom-yellow-approved",
          measure: null,
          validatedByPresident: true,
          vote: { no: 3, yes: 4 },
        },
        {
          count: 2,
          customColor: "red",
          customLabel: "Sanction personnalisée",
          customValue: -2,
          defId: "custom",
          eligibleVoterCount: 7,
          id: "custom-red-approved",
          measure: null,
          validatedByPresident: true,
          vote: { no: 3, yes: 4 },
        },
      ],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expectClose(coloredCustomPoints.penaltyPoints, -5);
    expectClose(
      coloredCustomPoints.finalScore ?? NaN,
      (baseline.finalScore ?? NaN) - 5,
    );
    expect(coloredCustomPoints.appliedPenaltyEventIds).toEqual([
      "custom-yellow-approved",
      "custom-red-approved",
    ]);

    const customBlack = computeCompetitorResult(
      CHOREO_2025_2026_PROFILE,
      category,
      "national",
      [],
      [
        {
          customColor: "black",
          customLabel: "Disqualification personnalisée",
          customValue: null,
          defId: "custom",
          eligibleVoterCount: 7,
          id: "custom-black-approved",
          measure: null,
          validatedByPresident: true,
          vote: { no: 3, yes: 4 },
        },
      ],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expect(customBlack.status).toBe("eliminated");
    expect(customBlack.finalScore).toBeNull();
    expect(customBlack.judgeResults).toEqual([]);
    expect(customBlack.appliedPenaltyEventIds).toEqual([
      "custom-black-approved",
    ]);

    expectRulesError(
      () =>
        computeCompetitorResult(
          CHOREO_2025_2026_PROFILE,
          category,
          "national",
          alphaChoreoSheets,
          [
            {
              customColor: "black",
              customLabel: "Noir chiffré invalide",
              customValue: -2,
              defId: "custom",
              id: "invalid-valued-custom-black",
              measure: null,
              validatedByPresident: true,
              vote: { no: 3, yes: 4 },
            },
          ],
          alphaTiming,
          { declaredPhrases: alphaDeclaredPhrases },
        ),
      "INVALID_CUSTOM_VALUE",
    );
    expectRulesError(
      () =>
        computeCompetitorResult(
          CHOREO_2025_2026_PROFILE,
          category,
          "national",
          alphaChoreoSheets,
          [
            {
              customColor: "yellow",
              customLabel: "Jaune sans valeur invalide",
              customValue: null,
              defId: "custom",
              id: "invalid-valueless-custom-yellow",
              measure: null,
              validatedByPresident: true,
              vote: { no: 3, yes: 4 },
            },
          ],
          alphaTiming,
          { declaredPhrases: alphaDeclaredPhrases },
        ),
      "INVALID_CUSTOM_VALUE",
    );
    expectRulesError(
      () =>
        computeCompetitorResult(
          CHOREO_2025_2026_PROFILE,
          category,
          "national",
          alphaChoreoSheets,
          [
            {
              customColor: "red",
              customLabel: null,
              customValue: null,
              defId: "invalidClaim",
              id: "invalid-color-on-catalog-card",
              measure: null,
              validatedByPresident: true,
              vote: { no: 3, yes: 4 },
            },
          ],
          alphaTiming,
          { declaredPhrases: alphaDeclaredPhrases },
        ),
      "INVALID_CUSTOM_VALUE",
    );
    expectRulesError(
      () =>
        computeCompetitorResult(
          CHOREO_2025_2026_PROFILE,
          category,
          "national",
          alphaChoreoSheets,
          [
            {
              customLabel: "Libellé catalogue remplacé",
              customValue: null,
              defId: "invalidClaim",
              id: "invalid-label-on-catalog-card",
              measure: null,
              validatedByPresident: true,
              vote: { no: 3, yes: 4 },
            },
          ],
          alphaTiming,
          { declaredPhrases: alphaDeclaredPhrases },
        ),
      "INVALID_PENALTY_EVENT",
    );
  });

  test("G1-ENG-06 vote families and definition flags control every adjustment", () => {
    const choreoCategory = categoryById(CHOREO_2025_2026_PROFILE, "duel");
    const choreoBaseline = computeCompetitorResult(
      CHOREO_2025_2026_PROFILE,
      choreoCategory,
      "national",
      alphaChoreoSheets,
      [],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    const noCardFamily = cloneValue(CHOREO_2025_2026_PROFILE);
    noCardFamily.vote.votedEvents = noCardFamily.vote.votedEvents.filter(
      (family) => family !== "cards",
    );
    const cardWithoutFamilyVote = computeCompetitorResult(
      noCardFamily,
      categoryById(noCardFamily, "duel"),
      "national",
      alphaChoreoSheets,
      [
        {
          customLabel: null,
          customValue: null,
          defId: "invalidClaim",
          id: "card-without-family-vote",
          measure: null,
          validatedByPresident: true,
          vote: null,
        },
      ],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expectClose(
      cardWithoutFamilyVote.finalScore ?? NaN,
      (choreoBaseline.finalScore ?? NaN) - 1,
    );

    const cardDefinitionOptOut = cloneValue(CHOREO_2025_2026_PROFILE);
    const invalidClaimCard = cardDefinitionOptOut.cards.find(
      ({ id }) => id === "invalidClaim",
    );
    if (invalidClaimCard === undefined) {
      throw new Error("Expected the invalid-claim card.");
    }
    invalidClaimCard.requiresVote = false;
    const cardWithoutDefinitionVote = computeCompetitorResult(
      cardDefinitionOptOut,
      categoryById(cardDefinitionOptOut, "duel"),
      "national",
      alphaChoreoSheets,
      [
        {
          customLabel: null,
          customValue: null,
          defId: "invalidClaim",
          id: "card-without-definition-vote",
          measure: null,
          validatedByPresident: true,
          vote: null,
        },
      ],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expectClose(
      cardWithoutDefinitionVote.finalScore ?? NaN,
      (choreoBaseline.finalScore ?? NaN) - 1,
    );

    const noFormulaFamily = cloneValue(CHOREO_2025_2026_PROFILE);
    noFormulaFamily.vote.votedEvents = noFormulaFamily.vote.votedEvents.filter(
      (family) => family !== "formulaPenalties",
    );
    const formulaWithoutFamilyVote = computeCompetitorResult(
      noFormulaFamily,
      categoryById(noFormulaFamily, "duel"),
      "national",
      alphaChoreoSheets,
      [
        {
          count: 2,
          customLabel: null,
          customValue: null,
          defId: "overDuration",
          id: "formula-without-family-vote",
          measure: 1,
          validatedByPresident: true,
          vote: null,
        },
      ],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expectClose(formulaWithoutFamilyVote.penaltyPoints, -2);

    const noBonusFamily = cloneValue(CHOREO_2025_2026_PROFILE);
    noBonusFamily.vote.votedEvents = noBonusFamily.vote.votedEvents.filter(
      (family) => family !== "bonuses",
    );
    const bonusWithoutFamilyVote = computeCompetitorResult(
      noBonusFamily,
      categoryById(noBonusFamily, "duel"),
      "national",
      alphaChoreoSheets,
      [
        {
          customLabel: null,
          customValue: null,
          defId: "greenCard",
          id: "bonus-without-family-vote",
          measure: null,
          validatedByPresident: true,
          vote: null,
        },
      ],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expectClose(bonusWithoutFamilyVote.bonusPoints, 0.5);

    const customWithoutFamilyVote = computeCompetitorResult(
      noCardFamily,
      categoryById(noCardFamily, "duel"),
      "national",
      alphaChoreoSheets,
      [
        {
          customLabel: "Décision personnalisée",
          customValue: -2,
          defId: "custom",
          id: "custom-without-family-vote",
          measure: null,
          validatedByPresident: true,
          vote: null,
        },
      ],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    expectClose(
      customWithoutFamilyVote.finalScore ?? NaN,
      (choreoBaseline.finalScore ?? NaN) - 2,
    );

    const kataProfile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const areaExit = kataProfile.fixedPenalties.find(
      ({ id }) => id === "areaExit",
    );
    if (areaExit === undefined) {
      throw new Error("Expected the kata area-exit penalty.");
    }
    areaExit.requiresVote = true;
    const kataCategory = categoryById(kataProfile, "dulon");
    const fixedWithoutFamilyVote = computeCompetitorResult(
      kataProfile,
      kataCategory,
      "national",
      martinKataSheets,
      [
        {
          customLabel: null,
          customValue: null,
          defId: "areaExit",
          id: "fixed-without-family-vote",
          measure: null,
          validatedByPresident: true,
          vote: null,
        },
      ],
      null,
    );
    expectClose(fixedWithoutFamilyVote.fixedPenaltyPoints, -5);

    const fixedFamilyEnabled = cloneValue(kataProfile);
    fixedFamilyEnabled.vote.votedEvents.push("fixedPenalties");
    const fixedMissingVote = computeCompetitorResult(
      fixedFamilyEnabled,
      categoryById(fixedFamilyEnabled, "dulon"),
      "national",
      martinKataSheets,
      [
        {
          customLabel: null,
          customValue: null,
          defId: "areaExit",
          id: "fixed-missing-vote",
          measure: null,
          validatedByPresident: true,
          vote: null,
        },
      ],
      null,
    );
    expectClose(fixedMissingVote.fixedPenaltyPoints, 0);
  });

  test("G1-ENG-07 trimmed mean falls back below its jury threshold", () => {
    const profile = cloneValue(CHOREO_2025_2026_PROFILE);
    profile.judging.jurySize.national = { max: 8, min: 2 };
    const result = computeCompetitorResult(
      profile,
      categoryById(profile, "battle"),
      "national",
      gammaChoreoSheets,
      [],
      gammaTiming,
      { declaredPhrases: gammaDeclaredPhrases, expectedJurySize: 3 },
    );
    expectClose(result.aggregatedJudgeScore ?? NaN, 22.25);
    expect(result.warnings).toEqual(["trimmedMeanFallback"]);
    const aggregation = aggregateJudgeScores(
      [22.25, 22.45, 22.05],
      "trimmedMean",
      4,
    );
    expectClose(aggregation.score, 22.25);
    expect(aggregation.warning).toBe("trimmedMeanFallback");

    const kataProfile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    kataProfile.judging.aggregation.national = "trimmedMean";
    const perComponentFallback = computeCompetitorResult(
      kataProfile,
      categoryById(kataProfile, "dulon"),
      "national",
      martinKataSheets,
      [],
      null,
    );
    expectClose(perComponentFallback.componentScores.technical ?? NaN, 68.5);
    expectClose(
      perComponentFallback.componentScores.engagement ?? NaN,
      19.0625,
    );
    expect(perComponentFallback.warnings).toEqual(["trimmedMeanFallback"]);
  });

  test("G1-ENG-08 non-ranked statuses follow the mandatory order", () => {
    const profile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const category = categoryById(profile, "dulon");
    const martin = computeCompetitorResult(
      profile,
      category,
      "national",
      martinKataSheets,
      martinPenaltyEvents,
      null,
    );
    const durand = computeCompetitorResult(
      profile,
      category,
      "national",
      durandKataSheets,
      durandPenaltyEvents,
      null,
    );
    const ranking = computeRanking(
      profile,
      [
        { entityId: "eliminated", result: martin },
        { entityId: "martin", result: martin },
        { entityId: "forfeit", result: martin },
        { entityId: "durand", result: durand },
        { entityId: "withdrawn", result: martin },
      ],
      {
        durand: "ranked",
        eliminated: "eliminated",
        forfeit: "forfeit",
        martin: "ranked",
        withdrawn: "withdrawn",
      },
      {},
    );
    expect(ranking.map(({ entityId }) => entityId)).toEqual([
      "durand",
      "martin",
      "withdrawn",
      "forfeit",
      "eliminated",
    ]);
    expectClose(ranking[0]?.rank ?? NaN, 1);
    expectClose(ranking[1]?.rank ?? NaN, 2);
    expect(ranking.slice(2).map(({ rank }) => rank)).toEqual([
      null,
      null,
      null,
    ]);

    const combinedFloorPenalty = cloneValue(martin);
    combinedFloorPenalty.combinedBeforePenalties = 2;
    combinedFloorPenalty.combinedAfterFixedPenalties = 0;
    combinedFloorPenalty.finalBeforeFinalPenalties = 0;
    combinedFloorPenalty.finalScore = 0;
    combinedFloorPenalty.fixedPenaltyPoints = -5;
    combinedFloorPenalty.penaltyPoints = 0;
    const finalFloorPenalty = cloneValue(martin);
    finalFloorPenalty.combinedBeforePenalties = 10;
    finalFloorPenalty.combinedAfterFixedPenalties = 10;
    finalFloorPenalty.finalBeforeFinalPenalties = 2;
    finalFloorPenalty.finalScore = 0;
    finalFloorPenalty.fixedPenaltyPoints = 0;
    finalFloorPenalty.penaltyPoints = -2;
    const scaleAwareRanking = computeRanking(
      profile,
      [
        { entityId: "combined-floor", result: combinedFloorPenalty },
        { entityId: "final-floor", result: finalFloorPenalty },
      ],
      { "combined-floor": "ranked", "final-floor": "ranked" },
      {},
    );
    expect(scaleAwareRanking.map(({ entityId }) => entityId)).toEqual([
      "combined-floor",
      "final-floor",
    ]);
    expect(scaleAwareRanking[0]?.tieBreak).toEqual({
      critere: "lowestPenaltyPoints",
      detail: "-1,0 vs -2,0",
    });

    const specialStatusRanking = computeRanking(
      profile,
      [{ entityId: "__proto__", result: martin }],
      {},
      {},
    );
    expect(specialStatusRanking[0]?.status).toBe("ranked");
    expectClose(specialStatusRanking[0]?.rank ?? NaN, 1);

    const ownSpecialStatuses = Object.fromEntries([
      ["__proto__", "ranked"],
      ["other", "ranked"],
    ]) as Record<string, "ranked">;
    expectRulesError(
      () =>
        computeRanking(
          profile,
          [
            { entityId: "__proto__", result: martin },
            { entityId: "other", result: martin },
          ],
          ownSpecialStatuses,
          {},
        ),
      "MISSING_JURY_DECISION",
    );
  });
});
