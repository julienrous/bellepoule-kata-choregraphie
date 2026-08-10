import { describe, expect, test } from "vitest";

import {
  CHOREO_2025_2026_PROFILE,
  KATA_2025_2026_PROFILE,
  aggregateJudgeScores,
  computeCompetitorResult,
  computeRanking,
  formatScore,
} from "../../src/rules/index.js";
import {
  alphaChoreoSheets,
  alphaDeclaredPhrases,
  alphaPenaltyEvents,
  alphaTiming,
  betaChoreoSheets,
  betaDeclaredPhrases,
  betaPenaltyEvents,
  betaTiming,
  deltaChoreoSheets,
  deltaDeclaredPhrases,
  deltaTiming,
  echoChoreoSheets,
  echoDeclaredPhrases,
  echoTiming,
  foxtrotChoreoSheets,
  foxtrotDeclaredPhrases,
  foxtrotTiming,
  gammaChoreoSheets,
  gammaDeclaredPhrases,
  gammaPenaltyEvents,
  gammaTiming,
  martinKataSheets,
} from "../fixtures/canonical.js";
import {
  categoryById,
  cloneValue,
  expectClose,
  expectCloseArray,
  kataCompetitionProfile,
} from "./test-helpers.js";

describe("choreography rules engine", () => {
  test("G1-CHORE-01 choreo_national_trimmed_mean", () => {
    const profile = CHOREO_2025_2026_PROFILE;
    const category = categoryById(profile, "duel");
    const alpha = computeCompetitorResult(
      profile,
      category,
      "national",
      alphaChoreoSheets,
      alphaPenaltyEvents,
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    const beta = computeCompetitorResult(
      profile,
      category,
      "national",
      betaChoreoSheets,
      betaPenaltyEvents,
      betaTiming,
      { declaredPhrases: betaDeclaredPhrases },
    );

    expectCloseArray(
      alpha.judgeResults.map(({ combined }) => combined),
      [24, 23.2, 25, 24, 22.9, 27.5, 20.9],
    );
    expectClose(alpha.aggregatedJudgeScore ?? NaN, 23.82);
    expectCloseArray(alpha.excludedJudgeScores, [27.5, 20.9]);
    expectClose(alpha.penaltyPoints, -2.5);
    expectClose(alpha.bonusPoints, 0.5);
    expectClose(alpha.finalScore ?? NaN, 21.82);

    expectCloseArray(
      beta.judgeResults.map(({ combined }) => combined),
      [21.8, 22.13, 21.91, 24.13, 19.22, 22.3, 21.48],
    );
    expectClose(beta.aggregatedJudgeScore ?? NaN, 21.924);
    expectCloseArray(beta.excludedJudgeScores, [24.13, 19.22]);
    expectClose(beta.bonusPoints, 0);
    expectClose(beta.finalScore ?? NaN, 21.924);

    const ranking = computeRanking(
      profile,
      [
        { entityId: "alpha", result: alpha },
        { entityId: "beta", result: beta },
      ],
      { alpha: "ranked", beta: "ranked" },
      {},
    );
    expect(ranking.map(({ entityId }) => entityId)).toEqual(["beta", "alpha"]);
    expect(formatScore(beta.finalScore ?? NaN, profile.rounding)).toBe("21,92");
    expect(formatScore(alpha.finalScore ?? NaN, profile.rounding)).toBe(
      "21,82",
    );
  });

  test("G1-CHORE-02 choreo_regional_opposition_penalty", () => {
    const profile = CHOREO_2025_2026_PROFILE;
    const category = categoryById(profile, "battle");
    const gamma = computeCompetitorResult(
      profile,
      category,
      "regional",
      gammaChoreoSheets,
      gammaPenaltyEvents,
      gammaTiming,
      { declaredPhrases: gammaDeclaredPhrases },
    );
    const delta = computeCompetitorResult(
      profile,
      category,
      "regional",
      deltaChoreoSheets,
      [],
      deltaTiming,
      { declaredPhrases: deltaDeclaredPhrases },
    );

    expectCloseArray(
      gamma.judgeResults.map(({ combined }) => combined),
      [22.25, 22.45, 22.05],
    );
    expectClose(gamma.aggregatedJudgeScore ?? NaN, 22.25);
    expectClose(gamma.penaltyPoints, -4);
    expectClose(gamma.finalScore ?? NaN, 18.25);
    expectClose(delta.aggregatedJudgeScore ?? NaN, 20.63);
    expectClose(delta.penaltyPoints, 0);
    expectClose(delta.finalScore ?? NaN, 20.63);

    const ranking = computeRanking(
      profile,
      [
        { entityId: "gamma", result: gamma },
        { entityId: "delta", result: delta },
      ],
      { delta: "ranked", gamma: "ranked" },
      {},
    );
    expect(ranking.map(({ entityId }) => entityId)).toEqual(["delta", "gamma"]);
  });

  test("G1-CHORE-03 choreo_tiebreak_cascade", () => {
    const profile = CHOREO_2025_2026_PROFILE;
    const category = categoryById(profile, "duel");
    const echo = computeCompetitorResult(
      profile,
      category,
      "regional",
      echoChoreoSheets,
      [],
      echoTiming,
      { declaredPhrases: echoDeclaredPhrases },
    );
    const foxtrot = computeCompetitorResult(
      profile,
      category,
      "regional",
      foxtrotChoreoSheets,
      [],
      foxtrotTiming,
      { declaredPhrases: foxtrotDeclaredPhrases },
    );

    expectCloseArray(
      echo.judgeResults.map(({ combined }) => combined),
      [22.6, 21.9],
    );
    expectCloseArray(
      foxtrot.judgeResults.map(({ combined }) => combined),
      [22.77, 21.73],
    );
    expectClose(echo.finalScore ?? NaN, 22.25);
    expectClose(foxtrot.finalScore ?? NaN, 22.25);
    expectClose(echo.componentScores.n1 ?? NaN, 16.375);
    expectClose(foxtrot.componentScores.n1 ?? NaN, 16);

    const results = [
      { entityId: "echo", result: echo },
      { entityId: "foxtrot", result: foxtrot },
    ];
    const statuses = { echo: "ranked", foxtrot: "ranked" } as const;
    const ranking = computeRanking(profile, results, statuses, {});
    expect(ranking.map(({ entityId }) => entityId)).toEqual([
      "echo",
      "foxtrot",
    ]);
    expect(ranking[0]?.tieBreak).toEqual({
      critere: "componentScore:n1",
      detail: "16,375 vs 16,0",
    });
    expect(ranking[1]?.tieBreak).toEqual(ranking[0]?.tieBreak);

    const reorderedProfile = cloneValue(profile);
    reorderedProfile.tieBreak = [
      { aggregation: "mean", componentId: "n2", kind: "componentScore" },
      { aggregation: "mean", componentId: "n1", kind: "componentScore" },
      { kind: "juryDecision" },
    ];
    const reversed = computeRanking(reorderedProfile, results, statuses, {});
    expect(reversed.map(({ entityId }) => entityId)).toEqual([
      "foxtrot",
      "echo",
    ]);
  });

  test("G1-CHORE-04 choreo_trimmed_mean_tie_values", () => {
    const aggregation = aggregateJudgeScores(
      [20, 22, 22, 23, 24, 24, 25],
      "trimmedMean",
      4,
    );
    expectClose(aggregation.score, 23);
    expectCloseArray(aggregation.excluded, [25, 20]);
    expect(aggregation.warning).toBeNull();
  });

  test("G1-CHORE-05 choreo_unvalidated_penalty_ignored", () => {
    const profile = CHOREO_2025_2026_PROFILE;
    const category = categoryById(profile, "duel");
    const baseline = computeCompetitorResult(
      profile,
      category,
      "national",
      alphaChoreoSheets,
      [],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );
    const unvalidatedPenalty = {
      customLabel: null,
      customValue: null,
      defId: "overDurationCard",
      id: "unvalidated-over-duration",
      measure: 12,
      validatedByPresident: false,
      vote: { no: 2, yes: 5 },
    } as const;
    const result = computeCompetitorResult(
      profile,
      category,
      "national",
      alphaChoreoSheets,
      [unvalidatedPenalty],
      alphaTiming,
      { declaredPhrases: alphaDeclaredPhrases },
    );

    expectClose(result.finalScore ?? NaN, baseline.finalScore ?? NaN);
    expectClose(result.penaltyPoints, 0);
    expect(result.appliedPenaltyEventIds).toEqual([]);

    const kataProfile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const kataCategory = categoryById(kataProfile, "dulon");
    const kataBaseline = computeCompetitorResult(
      kataProfile,
      kataCategory,
      "national",
      martinKataSheets,
      [],
      null,
    );
    const kataResult = computeCompetitorResult(
      kataProfile,
      kataCategory,
      "national",
      martinKataSheets,
      [
        {
          customLabel: null,
          customValue: null,
          defId: "areaExit",
          id: "unvalidated-area-exit",
          measure: null,
          validatedByPresident: false,
          vote: null,
        },
      ],
      null,
    );
    expectClose(kataResult.finalScore ?? NaN, kataBaseline.finalScore ?? NaN);
    expectClose(kataResult.fixedPenaltyPoints, 0);
    expect(kataResult.appliedPenaltyEventIds).toEqual([]);
  });
});
