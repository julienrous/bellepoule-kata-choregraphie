import { describe, expect, test } from "vitest";

import {
  KATA_2025_2026_PROFILE,
  computeCompetitorResult,
  computeRanking,
  formatScore,
} from "../../src/rules/index.js";
import {
  durandKataSheets,
  durandPenaltyEvents,
  martinKataSheets,
  martinPenaltyEvents,
  petitKataSheets,
} from "../fixtures/canonical.js";
import {
  categoryById,
  cloneValue,
  expectClose,
  expectCloseArray,
  kataCompetitionProfile,
} from "./test-helpers.js";

const noTiming = null;

describe("kata rules engine", () => {
  test("G1-KATA-01 kata_full_three_judges", () => {
    const profile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const result = computeCompetitorResult(
      profile,
      categoryById(profile, "dulon"),
      "national",
      martinKataSheets,
      martinPenaltyEvents,
      noTiming,
    );

    expectCloseArray(
      result.judgeResults.map(({ components }) => components.technical ?? NaN),
      [68.5, 69.75, 67.25],
    );
    expectClose(result.componentScores.technical ?? NaN, 68.5);
    expectCloseArray(
      result.judgeResults.map(({ components }) => components.engagement ?? NaN),
      [19.0625, 20.3125, 17.8125],
    );
    expectClose(result.componentScores.engagement ?? NaN, 19.0625);
    expectClose(result.combinedBeforePenalties ?? NaN, 87.5625);
    expectClose(result.combinedAfterFixedPenalties ?? NaN, 82.5625);
    expectClose(result.finalBeforeFinalPenalties ?? NaN, 16.5125);
    expectClose(result.finalScore ?? NaN, 16.0125);
    expect(formatScore(result.finalScore ?? NaN, profile.rounding)).toBe(
      "16,01",
    );
  });

  test("G1-KATA-02 kata_missed_pass", () => {
    const profile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const category = categoryById(profile, "dulon");
    const martin = computeCompetitorResult(
      profile,
      category,
      "national",
      martinKataSheets,
      martinPenaltyEvents,
      noTiming,
    );
    const durand = computeCompetitorResult(
      profile,
      category,
      "national",
      durandKataSheets,
      durandPenaltyEvents,
      noTiming,
    );

    expectCloseArray(
      durand.judgeResults.map(({ components }) => components.technical ?? NaN),
      [69.375, 69.125, 68.875],
    );
    expectClose(durand.componentScores.technical ?? NaN, 69.125);
    expectCloseArray(
      durand.judgeResults.map(({ components }) => components.engagement ?? NaN),
      [16.5, 17, 16],
    );
    expectClose(durand.componentScores.engagement ?? NaN, 16.5);
    expectClose(durand.combinedBeforePenalties ?? NaN, 85.625);
    expectClose(durand.finalBeforeFinalPenalties ?? NaN, 17.125);
    expectClose(durand.finalScore ?? NaN, 16.125);
    expect(formatScore(durand.finalScore ?? NaN, profile.rounding)).toBe(
      "16,13",
    );

    const ranking = computeRanking(
      profile,
      [
        { entityId: "martin", result: martin },
        { entityId: "durand", result: durand },
      ],
      { durand: "ranked", martin: "ranked" },
      {},
    );
    expect(ranking.map(({ entityId }) => entityId)).toEqual([
      "durand",
      "martin",
    ]);
    expectClose(ranking[0]?.rank ?? NaN, 1);
    expectClose(ranking[1]?.rank ?? NaN, 2);
  });

  test("G1-KATA-03 kata_cell_floor_zero", () => {
    const profile = KATA_2025_2026_PROFILE;
    const result = computeCompetitorResult(
      profile,
      categoryById(profile, "dulon"),
      "regional",
      petitKataSheets,
      [],
      noTiming,
    );

    expectClose(result.judgeResults[0]?.unitScores.technical?.cell2 ?? NaN, 0);
    expectClose(
      result.judgeResults[1]?.unitScores.technical?.cell2 ?? NaN,
      0.75,
    );
    expectCloseArray(
      result.judgeResults.map(({ components }) => components.technical ?? NaN),
      [55.25, 57.25],
    );
    expectClose(result.componentScores.technical ?? NaN, 56.25);
    expectCloseArray(
      result.judgeResults.map(({ components }) => components.engagement ?? NaN),
      [13.5, 15],
    );
    expectClose(result.componentScores.engagement ?? NaN, 14.25);
    expectClose(result.combinedBeforePenalties ?? NaN, 70.5);
    expectClose(result.finalScore ?? NaN, 14.1);
    expect(formatScore(result.finalScore ?? NaN, profile.rounding)).toBe(
      "14,10",
    );
  });

  test("G1-KATA-04 kata_black_card_eliminates", () => {
    const profile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const category = categoryById(profile, "dulon");
    const blackCard = {
      customLabel: null,
      customValue: null,
      defId: "injuryCaused",
      id: "martin-black-card",
      measure: null,
      validatedByPresident: true,
      vote: null,
    } as const;
    const martin = computeCompetitorResult(
      profile,
      category,
      "national",
      martinKataSheets,
      [...martinPenaltyEvents, blackCard],
      noTiming,
    );
    const durand = computeCompetitorResult(
      profile,
      category,
      "national",
      durandKataSheets,
      durandPenaltyEvents,
      noTiming,
    );

    expect(martin.status).toBe("eliminated");
    expect(martin.finalScore).toBeNull();
    expect(martin.judgeResults).toEqual([]);
    expect(martin.componentScores).toEqual({});
    expect(martin.combinedBeforePenalties).toBeNull();
    const eliminatedWithoutSheets = computeCompetitorResult(
      profile,
      category,
      "national",
      [],
      [blackCard],
      noTiming,
    );
    expect(eliminatedWithoutSheets.status).toBe("eliminated");
    expect(eliminatedWithoutSheets.finalScore).toBeNull();
    const ranking = computeRanking(
      profile,
      [
        { entityId: "martin", result: martin },
        { entityId: "durand", result: durand },
      ],
      { durand: "ranked", martin: "ranked" },
      {},
    );
    expect(ranking.map(({ entityId }) => entityId)).toEqual([
      "durand",
      "martin",
    ]);
    expectClose(ranking[0]?.rank ?? NaN, 1);
    expect(ranking[1]?.rank).toBeNull();
    expect(ranking[1]?.status).toBe("eliminated");
  });

  test("G1-KATA-05 kata_area_exit_cap", () => {
    const profile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const areaExits = Array.from({ length: 5 }, (_, index) => ({
      customLabel: null,
      customValue: null,
      defId: "areaExit",
      id: `area-exit-${index + 1}`,
      measure: null,
      validatedByPresident: true,
      vote: null,
    }));
    const originalEvents = cloneValue(areaExits);
    const result = computeCompetitorResult(
      profile,
      categoryById(profile, "dulon"),
      "national",
      martinKataSheets,
      areaExits,
      noTiming,
    );

    expectClose(result.fixedPenaltyPoints, -15);
    expectClose(result.combinedAfterFixedPenalties ?? NaN, 72.5625);
    expectClose(result.finalScore ?? NaN, 14.5125);
    expect(formatScore(result.finalScore ?? NaN, profile.rounding)).toBe(
      "14,51",
    );
    expect(result.appliedPenaltyEventIds).toHaveLength(3);
    expect(areaExits).toEqual(originalEvents);
    expect(areaExits).toHaveLength(5);

    const countedResult = computeCompetitorResult(
      profile,
      categoryById(profile, "dulon"),
      "national",
      martinKataSheets,
      [
        {
          ...areaExits[0]!,
          count: 5,
          id: "area-exit-counted",
        },
      ],
      noTiming,
    );
    expectClose(countedResult.fixedPenaltyPoints, -15);
    expectClose(countedResult.finalScore ?? NaN, 14.5125);
    expect(countedResult.appliedPenaltyEventIds).toEqual(["area-exit-counted"]);
  });

  test("G1-PROF-04 kata optional connection rules come from the profile", () => {
    const nullableProfile = kataCompetitionProfile(KATA_2025_2026_PROFILE);
    const nullableSheets = cloneValue(martinKataSheets);
    nullableSheets[0]!.run2!.connections[0]!.value = null;
    const nullableResult = computeCompetitorResult(
      nullableProfile,
      categoryById(nullableProfile, "dulon"),
      "national",
      nullableSheets,
      [],
      null,
    );
    expectClose(
      nullableResult.judgeResults[0]?.components.engagement ?? NaN,
      (120 / 158) * 25,
    );

    const nonNullableProfile = cloneValue(nullableProfile);
    const engagement = nonNullableProfile.components.find(
      ({ id }) => id === "engagement",
    );
    if (engagement?.kind !== "additiveGrid") {
      throw new Error("Expected the kata engagement component.");
    }
    const connection = engagement.optionalCriteria[0];
    if (connection === undefined) {
      throw new Error("Expected the kata connection criterion.");
    }
    connection.levels = connection.levels.filter(({ value }) => value !== null);
    expect(() =>
      computeCompetitorResult(
        nonNullableProfile,
        categoryById(nonNullableProfile, "dulon"),
        "national",
        nullableSheets,
        [],
        null,
      ),
    ).toThrow("Une connexion est hors de son échelle.");

    const alwaysAppliedProfile = cloneValue(nullableProfile);
    const alwaysAppliedEngagement = alwaysAppliedProfile.components.find(
      ({ id }) => id === "engagement",
    );
    if (alwaysAppliedEngagement?.kind !== "additiveGrid") {
      throw new Error("Expected the kata engagement component.");
    }
    const alwaysAppliedConnection = alwaysAppliedEngagement.optionalCriteria[0];
    if (alwaysAppliedConnection === undefined) {
      throw new Error("Expected the kata connection criterion.");
    }
    alwaysAppliedConnection.appliesOnlyWhenDeclared = false;
    if (alwaysAppliedProfile.units.kind !== "fixedCells") {
      throw new Error("Expected fixed kata cells.");
    }
    expect(() =>
      computeCompetitorResult(
        alwaysAppliedProfile,
        categoryById(alwaysAppliedProfile, "dulon"),
        "national",
        durandKataSheets,
        [],
        null,
      ),
    ).toThrow("Une connexion d’engagement est absente.");

    const explicitSheets = cloneValue(durandKataSheets);
    for (const sheet of explicitSheets) {
      if (sheet.run2 === null) {
        throw new Error("Expected the kata engagement run.");
      }
      sheet.run2.connections = alwaysAppliedProfile.units.cells
        .slice(0, -1)
        .map(({ id }) => ({ afterCellId: id, value: null }));
    }
    const explicitResult = computeCompetitorResult(
      alwaysAppliedProfile,
      categoryById(alwaysAppliedProfile, "dulon"),
      "national",
      explicitSheets,
      [],
      null,
    );
    expectCloseArray(
      explicitResult.judgeResults.map(
        ({ components }) => components.engagement ?? NaN,
      ),
      [16.5, 17, 16],
    );

    const bonusDenominatorProfile = cloneValue(nullableProfile);
    const bonusDenominatorEngagement = bonusDenominatorProfile.components.find(
      ({ id }) => id === "engagement",
    );
    if (bonusDenominatorEngagement?.kind !== "additiveGrid") {
      throw new Error("Expected the kata engagement component.");
    }
    bonusDenominatorEngagement.optionalCriteria[0]!.countsInMax = false;
    const bonusDenominatorResult = computeCompetitorResult(
      bonusDenominatorProfile,
      categoryById(bonusDenominatorProfile, "dulon"),
      "national",
      martinKataSheets,
      [],
      null,
    );
    expectClose(
      bonusDenominatorResult.judgeResults[0]?.components.engagement ?? NaN,
      (122 / 150) * 25,
    );

    const maximumSheets = cloneValue(martinKataSheets);
    for (const sheet of maximumSheets) {
      if (sheet.run2 === null) {
        throw new Error("Expected the kata engagement run.");
      }
      for (const cell of sheet.run2.cells) {
        cell.values = { fluidity: 10, focus: 5, interpretation: 10 };
      }
      for (const declaredConnection of sheet.run2.connections) {
        declaredConnection.value = 2;
      }
    }
    const cappedResult = computeCompetitorResult(
      bonusDenominatorProfile,
      categoryById(bonusDenominatorProfile, "dulon"),
      "national",
      maximumSheets,
      [],
      null,
    );
    expectCloseArray(
      cappedResult.judgeResults.map(
        ({ components }) => components.engagement ?? NaN,
      ),
      [25, 25, 25],
    );
  });
});
