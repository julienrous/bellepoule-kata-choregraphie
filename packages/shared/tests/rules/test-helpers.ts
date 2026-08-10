import { expect } from "vitest";

import type { EventCategory, RulesProfile } from "../../src/rules/types.js";

export function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

export function categoryById(
  profile: RulesProfile,
  categoryId: string,
): EventCategory {
  const category = profile.categories.find(({ id }) => id === categoryId);
  if (category === undefined) {
    throw new Error(`Missing test category ${categoryId}.`);
  }
  return category;
}

export function expectClose(actual: number, expected: number): void {
  expect(actual).toBeCloseTo(expected, 9);
}

export function expectCloseArray(
  actual: readonly number[],
  expected: readonly number[],
): void {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, index) => {
    const expectedValue = expected[index];
    if (expectedValue === undefined) {
      throw new Error(`Missing expected value at index ${index}.`);
    }
    expectClose(value, expectedValue);
  });
}

export function kataCompetitionProfile(profile: RulesProfile): RulesProfile {
  const competitionProfile = cloneValue(profile);
  if (competitionProfile.units.kind !== "fixedCells") {
    throw new Error("The kata fixture requires fixed cells.");
  }
  const cell2 = competitionProfile.units.cells.find(({ id }) => id === "cell2");
  if (cell2 === undefined) {
    throw new Error("The kata fixture requires cell2.");
  }
  cell2.passCount = 4;
  competitionProfile.builtin = false;
  competitionProfile.name = "Kata 2025-2026 (test)";
  return competitionProfile;
}
