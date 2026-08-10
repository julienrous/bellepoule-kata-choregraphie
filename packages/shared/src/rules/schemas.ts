import { z } from "zod";

import type { AdditiveGridComponent, RulesProfile } from "./types.js";

const textSchema = z.string().min(1);
const finiteNumberSchema = z.number().finite();
const nonNegativeNumberSchema = finiteNumberSchema.min(0);
const positiveNumberSchema = finiteNumberSchema.positive();
const nonNegativeIntegerSchema = z.number().int().min(0);
const positiveIntegerSchema = z.number().int().positive();

const individualEntitySchema = z.strictObject({
  kind: z.literal("individual"),
});
const unscoredRoleSchema = z.strictObject({
  id: textSchema,
  label: textSchema,
  maxCount: nonNegativeIntegerSchema.nullable(),
});
const teamEntitySchema = z
  .strictObject({
    kind: z.literal("team"),
    minCompetitors: positiveIntegerSchema,
    maxCompetitors: positiveIntegerSchema,
    requiresCaptain: z.boolean(),
    singleClub: z.boolean(),
    unscoredRoles: z.array(unscoredRoleSchema),
  })
  .refine(({ maxCompetitors, minCompetitors }) => {
    return minCompetitors <= maxCompetitors;
  });

const oppositionSchema = z.strictObject({
  minPercentOfPerformance: nonNegativeNumberSchema.max(100),
  countedFromCombatants: positiveIntegerSchema,
  graceSeconds: nonNegativeNumberSchema,
});
const runTimingSchema = z
  .strictObject({
    runId: z.enum(["run1", "run2", "performance"]),
    label: textSchema,
    minSeconds: nonNegativeNumberSchema.nullable(),
    maxSeconds: nonNegativeNumberSchema.nullable(),
    slotSeconds: nonNegativeNumberSchema.nullable(),
    opposition: oppositionSchema.nullable(),
  })
  .refine(({ maxSeconds, minSeconds }) => {
    return (
      minSeconds === null || maxSeconds === null || minSeconds <= maxSeconds
    );
  });
const eventCategorySchema = z.strictObject({
  id: textSchema,
  label: textSchema,
  entity: z.discriminatedUnion("kind", [
    individualEntitySchema,
    teamEntitySchema,
  ]),
  timing: z.array(runTimingSchema).min(1),
});

const cellSchema = z.strictObject({
  id: textSchema,
  label: textSchema,
  form: textSchema,
  passCount: z.number().int().min(4).max(8),
  value: positiveNumberSchema.nullable(),
});
const fixedCellsSchema = z.strictObject({
  kind: z.literal("fixedCells"),
  cells: z.array(cellSchema).min(1),
  cellValuePolicy: z.discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("equalShare"),
      totalPoints: positiveNumberSchema,
    }),
    z.strictObject({ kind: z.literal("explicit") }),
  ]),
  passValuePolicy: z.literal("equalSplit"),
  connectionsAllowed: z.boolean(),
});
const phraseClassSchema = z.strictObject({
  id: textSchema,
  label: textSchema,
  weight: positiveNumberSchema,
});
const declaredPhrasesSchema = z
  .strictObject({
    kind: z.literal("declaredPhrases"),
    minPhrases: positiveIntegerSchema.nullable(),
    maxPhrases: positiveIntegerSchema.nullable(),
    classes: z.array(phraseClassSchema).min(1),
    missedUnitPolicy: z.enum(["scoreZero", "excludeFromMean"]),
  })
  .refine(({ maxPhrases, minPhrases }) => {
    return (
      minPhrases === null || maxPhrases === null || minPhrases <= maxPhrases
    );
  });

const integerInputSchema = z.strictObject({
  kind: z.literal("integer"),
  min: nonNegativeNumberSchema,
});
const stepInputSchema = z.strictObject({
  kind: z.literal("step"),
  stepValue: positiveNumberSchema,
  min: nonNegativeNumberSchema,
});
const levelSchema = z.strictObject({
  label: textSchema,
  value: nonNegativeNumberSchema,
});
const levelsInputSchema = z.strictObject({
  kind: z.literal("levels"),
  levels: z.array(levelSchema).min(1),
});
const criterionSchema = z
  .strictObject({
    id: textSchema,
    label: textSchema,
    max: positiveNumberSchema,
    input: z.discriminatedUnion("kind", [
      integerInputSchema,
      stepInputSchema,
      levelsInputSchema,
    ]),
  })
  .superRefine((criterion, context) => {
    if (
      criterion.input.kind !== "levels" &&
      criterion.input.min > criterion.max
    ) {
      context.addIssue({
        code: "custom",
        message: "Criterion minimum cannot exceed its maximum.",
        path: ["input", "min"],
      });
    }
    if (
      criterion.input.kind === "integer" &&
      (!Number.isInteger(criterion.input.min) ||
        !Number.isInteger(criterion.max))
    ) {
      context.addIssue({
        code: "custom",
        message: "Integer criterion bounds must be integers.",
        path: ["input"],
      });
    }
    if (criterion.input.kind === "step") {
      const stepCount =
        (criterion.max - criterion.input.min) / criterion.input.stepValue;
      if (Math.abs(stepCount - Math.round(stepCount)) > 1e-9) {
        context.addIssue({
          code: "custom",
          message: "Criterion maximum must be reachable by its step.",
          path: ["input", "stepValue"],
        });
      }
    }
    if (criterion.input.kind === "levels") {
      const values = new Set<number>();
      criterion.input.levels.forEach(({ value }, index) => {
        if (value > criterion.max) {
          context.addIssue({
            code: "custom",
            message: "Criterion level cannot exceed its maximum.",
            path: ["input", "levels", index, "value"],
          });
        }
        if (values.has(value)) {
          context.addIssue({
            code: "custom",
            message: "Criterion level values must be unique.",
            path: ["input", "levels", index, "value"],
          });
        }
        values.add(value);
      });
      if (
        !criterion.input.levels.some(
          ({ value }) => Math.abs(value - criterion.max) <= 1e-9,
        )
      ) {
        context.addIssue({
          code: "custom",
          message: "Criterion maximum must be one of its levels.",
          path: ["input", "levels"],
        });
      }
    }
  });
const optionalCriterionSchema = z.strictObject({
  id: textSchema,
  label: textSchema,
  levels: z
    .array(
      z.strictObject({
        label: textSchema,
        value: finiteNumberSchema.nullable(),
      }),
    )
    .min(1),
  appliesOnlyWhenDeclared: z.boolean(),
  countsInMax: z.boolean(),
});
const componentBaseShape = {
  id: textSchema,
  label: textSchema,
  runId: z.enum(["run1", "run2", "performance"]),
  weight: positiveNumberSchema,
};
const subtractiveComponentSchema = z.strictObject({
  ...componentBaseShape,
  kind: z.literal("subtractive"),
  per: z.literal("cell"),
  deductions: z
    .array(
      z.strictObject({
        id: textSchema,
        label: textSchema,
        value: finiteNumberSchema.negative(),
        rank: positiveIntegerSchema,
      }),
    )
    .min(1),
  missedPassScoresZero: z.boolean(),
  floorZeroPerUnit: z.boolean(),
  maxOccurrencesPerPassPerCriterion: positiveIntegerSchema.nullable(),
});
const additiveGridComponentSchema = z.strictObject({
  ...componentBaseShape,
  kind: z.literal("additiveGrid"),
  per: z.enum(["cell", "performance"]),
  criteria: z.array(criterionSchema).min(1),
  optionalCriteria: z.array(optionalCriterionSchema),
  normalization: z.enum(["scaleToWeight", "none"]),
});
const perUnitGridComponentSchema = z.strictObject({
  ...componentBaseShape,
  kind: z.literal("perUnitGrid"),
  per: z.literal("phrase"),
  criteria: z.array(criterionSchema).min(1),
  applyClassWeight: z.boolean(),
  aggregate: z.literal("mean"),
  coefficient: positiveNumberSchema,
});

const juryBoundsSchema = z
  .strictObject({ min: positiveIntegerSchema, max: positiveIntegerSchema })
  .refine(({ max, min }) => min <= max);
const judgingSchema = z.strictObject({
  jurySize: z.strictObject({
    regional: juryBoundsSchema,
    national: juryBoundsSchema,
  }),
  aggregation: z.strictObject({
    regional: z.enum(["mean", "trimmedMean"]),
    national: z.enum(["mean", "trimmedMean"]),
  }),
  trimmedMeanMinJury: z.number().int().min(3),
  aggregationStage: z.enum(["perComponent", "onCombined"]),
});
const combinationSchema = z.strictObject({
  formula: z.literal("weightedSum"),
  combinedScaleMax: positiveNumberSchema,
  finalScale: z.strictObject({ divideBy: positiveNumberSchema }).nullable(),
  combinedFloorZero: z.boolean(),
  finalFloorZero: z.boolean(),
});

const fixedPenaltySchema = z.strictObject({
  id: textSchema,
  label: textSchema,
  value: finiteNumberSchema.negative(),
  appliesTo: z.enum(["combined", "final"]),
  maxOccurrences: positiveIntegerSchema.nullable(),
  requiresVote: z.boolean(),
});
const cardEffectSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("points"),
    value: finiteNumberSchema.negative(),
  }),
  z.strictObject({ kind: z.literal("formula"), formulaPenaltyId: textSchema }),
  z.strictObject({ kind: z.literal("elimination") }),
]);
const cardSchema = z.strictObject({
  id: textSchema,
  color: z.enum(["yellow", "red", "black"]),
  label: textSchema,
  effect: cardEffectSchema,
  appliesTo: z.enum(["combined", "final"]),
  requiresVote: z.boolean(),
  enabled: z.boolean(),
  maxOccurrences: positiveIntegerSchema.nullable(),
});
const formulaPenaltySchema = z.strictObject({
  id: textSchema,
  label: textSchema,
  input: z.enum([
    "overDurationSeconds",
    "underDurationSeconds",
    "missingOppositionPercent",
  ]),
  pointsPerUnit: finiteNumberSchema.negative(),
  unit: z.discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("startedSlice"),
      sliceSeconds: positiveNumberSchema,
    }),
    z.strictObject({ kind: z.literal("startedPercent") }),
  ]),
  cardColor: z.literal("red"),
  appliesTo: z.literal("final"),
  requiresVote: z.boolean(),
});
const bonusSchema = z.strictObject({
  id: textSchema,
  color: z.literal("green"),
  label: textSchema,
  value: positiveNumberSchema,
  appliesTo: z.literal("final"),
  requiresVote: z.boolean(),
  maxOccurrences: positiveIntegerSchema,
});
const voteSchema = z.strictObject({
  votedEvents: z.array(
    z.enum(["cards", "fixedPenalties", "formulaPenalties", "bonuses"]),
  ),
  presidentVotes: z.boolean(),
  majority: z.literal("strictOverHalf"),
  exemptCardIds: z.array(textSchema),
});
const tieBreakSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("noPenalty") }),
  z.strictObject({ kind: z.literal("lowestPenaltyPoints") }),
  z.strictObject({ kind: z.literal("hasBonus"), bonusId: textSchema }),
  z.strictObject({
    kind: z.literal("componentScore"),
    componentId: textSchema,
    aggregation: z.literal("mean"),
  }),
  z.strictObject({ kind: z.literal("juryDecision") }),
]);
const roundingSchema = z.strictObject({
  intermediate: z.literal("none"),
  displayDecimals: z.number().int().min(0).max(20),
  displayRounding: z.literal("halfUp"),
  tieEpsilon: positiveNumberSchema,
});

function reportDuplicateIds(
  values: readonly { id: string }[],
  path: (string | number)[],
  context: z.RefinementCtx,
): void {
  const seen = new Set<string>();
  values.forEach(({ id }, index) => {
    if (seen.has(id)) {
      context.addIssue({
        code: "custom",
        message: `Duplicate id: ${id}`,
        path: [...path, index, "id"],
      });
    }
    seen.add(id);
  });
}

export const rulesProfileSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    id: z.string().uuid(),
    name: textSchema,
    season: textSchema,
    mode: z.enum(["kata", "choreo"]),
    sourceRegulation: textSchema,
    revision: nonNegativeIntegerSchema,
    builtin: z.boolean(),
    unconfirmed: z.array(textSchema),
    categories: z.array(eventCategorySchema).min(1),
    units: z.discriminatedUnion("kind", [
      fixedCellsSchema,
      declaredPhrasesSchema,
    ]),
    components: z
      .array(
        z.discriminatedUnion("kind", [
          subtractiveComponentSchema,
          additiveGridComponentSchema,
          perUnitGridComponentSchema,
        ]),
      )
      .min(1),
    judging: judgingSchema,
    combination: combinationSchema,
    fixedPenalties: z.array(fixedPenaltySchema),
    cards: z.array(cardSchema),
    formulaPenalties: z.array(formulaPenaltySchema),
    bonuses: z.array(bonusSchema),
    vote: voteSchema,
    tieBreak: z.array(tieBreakSchema).min(1),
    rounding: roundingSchema,
  })
  .superRefine((profile, context) => {
    reportDuplicateIds(profile.categories, ["categories"], context);
    reportDuplicateIds(profile.components, ["components"], context);
    reportDuplicateIds(profile.fixedPenalties, ["fixedPenalties"], context);
    reportDuplicateIds(profile.cards, ["cards"], context);
    reportDuplicateIds(profile.formulaPenalties, ["formulaPenalties"], context);
    reportDuplicateIds(profile.bonuses, ["bonuses"], context);

    const sanctionIdOwners = new Map<string, string>();
    const reportSanctionIds = (
      values: readonly { id: string }[],
      family: "fixedPenalties" | "cards" | "formulaPenalties" | "bonuses",
    ): void => {
      values.forEach(({ id }, index) => {
        if (id === "custom") {
          context.addIssue({
            code: "custom",
            message: "The custom sanction id is reserved.",
            path: [family, index, "id"],
          });
        }
        const owner = sanctionIdOwners.get(id);
        if (owner !== undefined) {
          context.addIssue({
            code: "custom",
            message: `Sanction id ${id} is already used by ${owner}.`,
            path: [family, index, "id"],
          });
        } else {
          sanctionIdOwners.set(id, family);
        }
      });
    };
    reportSanctionIds(profile.fixedPenalties, "fixedPenalties");
    reportSanctionIds(profile.cards, "cards");
    reportSanctionIds(profile.formulaPenalties, "formulaPenalties");
    reportSanctionIds(profile.bonuses, "bonuses");

    if (profile.mode === "kata" && profile.units.kind !== "fixedCells") {
      context.addIssue({
        code: "custom",
        message: "Kata profiles require fixed cells.",
        path: ["units", "kind"],
      });
    }
    if (profile.mode === "choreo" && profile.units.kind !== "declaredPhrases") {
      context.addIssue({
        code: "custom",
        message: "Choreography profiles require declared phrases.",
        path: ["units", "kind"],
      });
    }
    const combinedWeight = profile.components.reduce(
      (sum, component) => sum + component.weight,
      0,
    );
    if (
      Math.abs(combinedWeight - profile.combination.combinedScaleMax) > 1e-9
    ) {
      context.addIssue({
        code: "custom",
        message: "Component weights must match the combined scale maximum.",
        path: ["combination", "combinedScaleMax"],
      });
    }
    if (profile.units.kind === "fixedCells") {
      reportDuplicateIds(profile.units.cells, ["units", "cells"], context);
      const explicit = profile.units.cellValuePolicy.kind === "explicit";
      profile.units.cells.forEach(({ value }, index) => {
        if ((explicit && value === null) || (!explicit && value !== null)) {
          context.addIssue({
            code: "custom",
            message: "Cell values must match the selected value policy.",
            path: ["units", "cells", index, "value"],
          });
        }
      });
      const subtractiveComponents = profile.components.filter(
        (component) => component.kind === "subtractive",
      );
      if (subtractiveComponents.length !== 1) {
        context.addIssue({
          code: "custom",
          message: "A kata profile requires one subtractive component.",
          path: ["components"],
        });
      }
      const technicalMaximum =
        profile.units.cellValuePolicy.kind === "equalShare"
          ? profile.units.cellValuePolicy.totalPoints
          : profile.units.cells.reduce(
              (sum, cell) => sum + (cell.value ?? 0),
              0,
            );
      const subtractive = subtractiveComponents[0];
      if (
        subtractive !== undefined &&
        Math.abs(subtractive.weight - technicalMaximum) > 1e-9
      ) {
        context.addIssue({
          code: "custom",
          message: "The subtractive weight must match the cell total.",
          path: [
            "components",
            profile.components.indexOf(subtractive),
            "weight",
          ],
        });
      }

      const additiveComponents = profile.components.filter(
        (component): component is AdditiveGridComponent =>
          component.kind === "additiveGrid" &&
          component.per === "cell" &&
          component.runId === "run2",
      );
      const connectionOwners = additiveComponents.filter(
        ({ optionalCriteria }) => optionalCriteria.length > 0,
      );
      const criterionOwners = new Map<string, number>();
      additiveComponents.forEach((component) => {
        const componentIndex = profile.components.indexOf(component);
        if (component.optionalCriteria.length > 1) {
          context.addIssue({
            code: "custom",
            message: "A kata grid can define at most one connection criterion.",
            path: ["components", componentIndex, "optionalCriteria"],
          });
        }
        component.criteria.forEach(({ id }, criterionIndex) => {
          if (criterionOwners.has(id)) {
            context.addIssue({
              code: "custom",
              message:
                "Kata grid criterion ids must be unique across components.",
              path: [
                "components",
                componentIndex,
                "criteria",
                criterionIndex,
                "id",
              ],
            });
          } else {
            criterionOwners.set(id, componentIndex);
          }
        });
      });
      if (profile.units.connectionsAllowed && connectionOwners.length !== 1) {
        context.addIssue({
          code: "custom",
          message: "A kata profile with connections requires one owning grid.",
          path: ["components"],
        });
      }
      if (!profile.units.connectionsAllowed && connectionOwners.length !== 0) {
        context.addIssue({
          code: "custom",
          message:
            "A kata profile without connections cannot define their criterion.",
          path: ["components"],
        });
      }
    } else {
      reportDuplicateIds(profile.units.classes, ["units", "classes"], context);
    }

    profile.categories.forEach((category, categoryIndex) => {
      const runIds = category.timing.map(({ runId }) => ({ id: runId }));
      reportDuplicateIds(
        runIds,
        ["categories", categoryIndex, "timing"],
        context,
      );
      const expectedRunIds = new Set<"run1" | "run2" | "performance">(
        profile.mode === "kata" ? ["run1", "run2"] : ["performance"],
      );
      const actualRunIds = new Set(category.timing.map(({ runId }) => runId));
      if (
        actualRunIds.size !== expectedRunIds.size ||
        [...actualRunIds].some((runId) => !expectedRunIds.has(runId))
      ) {
        context.addIssue({
          code: "custom",
          message: "Category timings must match the runs required by the mode.",
          path: ["categories", categoryIndex, "timing"],
        });
      }
      if (
        (profile.mode === "kata" && category.entity.kind !== "individual") ||
        (profile.mode === "choreo" && category.entity.kind !== "team")
      ) {
        context.addIssue({
          code: "custom",
          message: "Category entity kind must match the profile mode.",
          path: ["categories", categoryIndex, "entity", "kind"],
        });
      }
      category.timing.forEach((timing, timingIndex) => {
        if (
          !profile.components.some(
            (component) => component.runId === timing.runId,
          )
        ) {
          context.addIssue({
            code: "custom",
            message: "Every category timing must be used by a component.",
            path: ["categories", categoryIndex, "timing", timingIndex],
          });
        }
        if (
          timing.slotSeconds !== null &&
          timing.maxSeconds !== null &&
          timing.slotSeconds < timing.maxSeconds
        ) {
          context.addIssue({
            code: "custom",
            message: "A timing slot cannot be shorter than its performance.",
            path: [
              "categories",
              categoryIndex,
              "timing",
              timingIndex,
              "slotSeconds",
            ],
          });
        }
        if (timing.opposition !== null) {
          if (category.entity.kind !== "team") {
            context.addIssue({
              code: "custom",
              message: "Opposition timing requires a team category.",
              path: [
                "categories",
                categoryIndex,
                "timing",
                timingIndex,
                "opposition",
              ],
            });
          } else if (
            timing.opposition.countedFromCombatants >
            category.entity.maxCompetitors
          ) {
            context.addIssue({
              code: "custom",
              message:
                "Opposition cannot require more combatants than the category allows.",
              path: [
                "categories",
                categoryIndex,
                "timing",
                timingIndex,
                "opposition",
                "countedFromCombatants",
              ],
            });
          }
        }
      });
    });
    const choreoCriterionOwners = {
      n1: new Map<string, number>(),
      n2: new Map<string, number>(),
    };
    profile.components.forEach((component, componentIndex) => {
      const supported =
        profile.mode === "kata"
          ? (component.kind === "subtractive" && component.runId === "run1") ||
            (component.kind === "additiveGrid" &&
              component.per === "cell" &&
              component.runId === "run2")
          : (component.kind === "perUnitGrid" &&
              component.runId === "performance") ||
            (component.kind === "additiveGrid" &&
              component.per === "performance" &&
              component.runId === "performance");
      if (!supported) {
        context.addIssue({
          code: "custom",
          message:
            "The component cannot be represented by this mode's judge sheet.",
          path: ["components", componentIndex],
        });
      }
      profile.categories.forEach((category, categoryIndex) => {
        if (!category.timing.some(({ runId }) => runId === component.runId)) {
          context.addIssue({
            code: "custom",
            message: "Component run is absent from a category.",
            path: ["categories", categoryIndex, "timing"],
          });
        }
      });
      if (component.kind === "subtractive") {
        reportDuplicateIds(
          component.deductions,
          ["components", componentIndex, "deductions"],
          context,
        );
      } else {
        reportDuplicateIds(
          component.criteria,
          ["components", componentIndex, "criteria"],
          context,
        );
        const choreoChannel =
          profile.mode === "choreo" && component.kind === "perUnitGrid"
            ? "n1"
            : profile.mode === "choreo" &&
                component.kind === "additiveGrid" &&
                component.per === "performance"
              ? "n2"
              : null;
        if (choreoChannel !== null) {
          const owners = choreoCriterionOwners[choreoChannel];
          component.criteria.forEach(({ id }, criterionIndex) => {
            if (owners.has(id)) {
              context.addIssue({
                code: "custom",
                message:
                  "Criterion ids must be unique within a choreography sheet channel.",
                path: [
                  "components",
                  componentIndex,
                  "criteria",
                  criterionIndex,
                  "id",
                ],
              });
            } else {
              owners.set(id, componentIndex);
            }
          });
        }
        if (component.kind === "additiveGrid") {
          reportDuplicateIds(
            component.optionalCriteria,
            ["components", componentIndex, "optionalCriteria"],
            context,
          );
        }
        if (
          component.kind === "additiveGrid" &&
          component.normalization === "none"
        ) {
          const perUnitMaximum = component.criteria.reduce(
            (sum, criterion) => sum + criterion.max,
            0,
          );
          const fixedCellCount =
            profile.units.kind === "fixedCells"
              ? profile.units.cells.length
              : null;
          const unitCount =
            component.per === "cell" && fixedCellCount !== null
              ? fixedCellCount
              : 1;
          const optionalMaximum =
            component.per === "cell" && fixedCellCount !== null
              ? component.optionalCriteria.reduce((sum, optional) => {
                  const numericLevels = optional.levels.flatMap(({ value }) =>
                    value === null ? [] : [value],
                  );
                  if (numericLevels.length === 0) {
                    return sum;
                  }
                  const mayContributeZero =
                    optional.appliesOnlyWhenDeclared ||
                    optional.levels.some(({ value }) => value === null);
                  const levelMaximum = Math.max(...numericLevels);
                  const perConnectionMaximum = mayContributeZero
                    ? Math.max(0, levelMaximum)
                    : levelMaximum;
                  return (
                    sum + perConnectionMaximum * Math.max(0, fixedCellCount - 1)
                  );
                }, 0)
              : 0;
          if (
            Math.abs(
              perUnitMaximum * unitCount + optionalMaximum - component.weight,
            ) > 1e-9
          ) {
            context.addIssue({
              code: "custom",
              message: "An unnormalized grid maximum must match its weight.",
              path: ["components", componentIndex, "weight"],
            });
          }
        }
      }
      if (
        component.kind === "perUnitGrid" &&
        profile.units.kind === "declaredPhrases"
      ) {
        const rawMaximum = component.criteria.reduce(
          (sum, criterion) => sum + criterion.max,
          0,
        );
        const classMaximum = component.applyClassWeight
          ? Math.max(...profile.units.classes.map(({ weight }) => weight))
          : 1;
        if (
          Math.abs(
            rawMaximum * classMaximum * component.coefficient -
              component.weight,
          ) > 1e-9
        ) {
          context.addIssue({
            code: "custom",
            message: "The per-unit component maximum must match its weight.",
            path: ["components", componentIndex, "weight"],
          });
        }
      }
      if (
        profile.mode === "choreo" &&
        component.kind === "additiveGrid" &&
        component.optionalCriteria.length > 0
      ) {
        context.addIssue({
          code: "custom",
          message:
            "Choreography performance grids cannot define optional criteria.",
          path: ["components", componentIndex, "optionalCriteria"],
        });
      }
    });

    const formulaById = new Map(
      profile.formulaPenalties.map((formula) => [formula.id, formula]),
    );
    profile.cards.forEach((card, index) => {
      const eliminates = card.effect.kind === "elimination";
      if ((card.color === "black") !== eliminates) {
        context.addIssue({
          code: "custom",
          message: "A black card must be the only elimination card.",
          path: ["cards", index, "effect"],
        });
      }
      if (card.effect.kind === "formula") {
        const formula = formulaById.get(card.effect.formulaPenaltyId);
        if (formula === undefined) {
          context.addIssue({
            code: "custom",
            message: "Card references an unknown formula penalty.",
            path: ["cards", index, "effect", "formulaPenaltyId"],
          });
        } else {
          if (card.color !== formula.cardColor) {
            context.addIssue({
              code: "custom",
              message: "A formula card must use its formula card color.",
              path: ["cards", index, "color"],
            });
          }
          if (card.appliesTo !== formula.appliesTo) {
            context.addIssue({
              code: "custom",
              message: "A formula card must use its formula application scale.",
              path: ["cards", index, "appliesTo"],
            });
          }
        }
      }
    });
    const cardIds = new Set(profile.cards.map(({ id }) => id));
    profile.vote.exemptCardIds.forEach((id, index) => {
      if (!cardIds.has(id)) {
        context.addIssue({
          code: "custom",
          message: "Vote exemption references an unknown card.",
          path: ["vote", "exemptCardIds", index],
        });
      }
    });
    const componentIds = new Set(profile.components.map(({ id }) => id));
    const bonusIds = new Set(profile.bonuses.map(({ id }) => id));
    const juryDecisionIndexes = profile.tieBreak.flatMap((criterion, index) =>
      criterion.kind === "juryDecision" ? [index] : [],
    );
    if (
      juryDecisionIndexes.length !== 1 ||
      juryDecisionIndexes[0] !== profile.tieBreak.length - 1
    ) {
      context.addIssue({
        code: "custom",
        message:
          "A tie-break cascade requires exactly one final jury decision.",
        path: ["tieBreak"],
      });
    }
    profile.tieBreak.forEach((criterion, index) => {
      if (
        criterion.kind === "componentScore" &&
        !componentIds.has(criterion.componentId)
      ) {
        context.addIssue({
          code: "custom",
          message: "Tie-break references an unknown component.",
          path: ["tieBreak", index, "componentId"],
        });
      }
      if (criterion.kind === "hasBonus" && !bonusIds.has(criterion.bonusId)) {
        context.addIssue({
          code: "custom",
          message: "Tie-break references an unknown bonus.",
          path: ["tieBreak", index, "bonusId"],
        });
      }
    });
  });

const valuesByCriterionSchema = z.record(textSchema, finiteNumberSchema);
const deductionEventSchema = z.strictObject({ deductionId: textSchema });
const kataPassSchema = z.strictObject({
  passIndex: positiveIntegerSchema,
  missed: z.boolean(),
  deductions: z.array(deductionEventSchema),
});
const kataRun1Schema = z.strictObject({
  cells: z.array(
    z.strictObject({
      cellId: textSchema,
      passes: z.array(kataPassSchema),
    }),
  ),
});
const kataRun2Schema = z.strictObject({
  cells: z.array(
    z.strictObject({ cellId: textSchema, values: valuesByCriterionSchema }),
  ),
  connections: z.array(
    z.strictObject({
      afterCellId: textSchema,
      value: finiteNumberSchema.nullable(),
    }),
  ),
});

export const kataJudgeSheetSchema = z.strictObject({
  judgeSlot: positiveIntegerSchema,
  run1: kataRun1Schema.nullable(),
  run2: kataRun2Schema.nullable(),
  validated: z.boolean(),
});

export const choreoJudgeSheetSchema = z.strictObject({
  judgeSlot: positiveIntegerSchema,
  n1: z.array(
    z.strictObject({
      phraseIndex: positiveIntegerSchema,
      values: valuesByCriterionSchema,
      missed: z.boolean(),
    }),
  ),
  n2: valuesByCriterionSchema.nullable(),
  validated: z.boolean(),
});

export const penaltyEventSchema = z
  .strictObject({
    id: textSchema,
    defId: textSchema,
    customLabel: z.string().nullable(),
    customValue: finiteNumberSchema.nullable(),
    customColor: z.enum(["yellow", "red", "black"]).nullable().optional(),
    measure: nonNegativeNumberSchema.nullable(),
    count: positiveIntegerSchema.nullable().optional(),
    vote: z
      .strictObject({
        yes: nonNegativeIntegerSchema,
        no: nonNegativeIntegerSchema,
      })
      .nullable(),
    eligibleVoterCount: nonNegativeIntegerSchema.nullable().optional(),
    validatedByPresident: z.boolean(),
  })
  .superRefine((event, context) => {
    const isCustom = event.defId === "custom";
    if (
      !isCustom &&
      event.customColor !== undefined &&
      event.customColor !== null
    ) {
      context.addIssue({
        code: "custom",
        message: "Only custom sanctions can declare a custom color.",
        path: ["customColor"],
      });
      return;
    }
    if (!isCustom) {
      if (event.customLabel !== null) {
        context.addIssue({
          code: "custom",
          message: "A catalog sanction cannot override its label.",
          path: ["customLabel"],
        });
      }
      if (event.customValue !== null) {
        context.addIssue({
          code: "custom",
          message: "A catalog sanction cannot override its point value.",
          path: ["customValue"],
        });
      }
      return;
    }
    if (event.customLabel === null || event.customLabel.trim() === "") {
      context.addIssue({
        code: "custom",
        message: "A custom sanction requires a label.",
        path: ["customLabel"],
      });
    }
    if (event.customColor === "black") {
      if (event.customValue !== null) {
        context.addIssue({
          code: "custom",
          message: "A custom black card cannot declare a point value.",
          path: ["customValue"],
        });
      }
      return;
    }
    if (event.customValue === null || event.customValue >= 0) {
      context.addIssue({
        code: "custom",
        message: "A custom point sanction requires a negative value.",
        path: ["customValue"],
      });
    }
  });

export const timingMeasuresSchema = z
  .strictObject({
    runId: textSchema,
    performanceSeconds: nonNegativeNumberSchema.nullable(),
    oppositionSeconds: nonNegativeNumberSchema.nullable(),
  })
  .superRefine((timing, context) => {
    if (
      timing.performanceSeconds === null &&
      timing.oppositionSeconds !== null
    ) {
      context.addIssue({
        code: "custom",
        message: "Opposition time requires a performance time.",
        path: ["oppositionSeconds"],
      });
    }
    if (
      timing.performanceSeconds !== null &&
      timing.oppositionSeconds !== null &&
      timing.oppositionSeconds > timing.performanceSeconds
    ) {
      context.addIssue({
        code: "custom",
        message: "Opposition time cannot exceed performance time.",
        path: ["oppositionSeconds"],
      });
    }
  });

export const declaredPhraseSchema = z.strictObject({
  phraseIndex: positiveIntegerSchema,
  classId: textSchema,
});

export const computeOptionsSchema = z.strictObject({
  declaredPhrases: z.array(declaredPhraseSchema).readonly().optional(),
  expectedJurySize: positiveIntegerSchema.optional(),
});

export const rulesEngineWarningCodeSchema = z.enum([
  "jurySizeOutOfBounds",
  "trimmedMeanFallback",
]);

export const rulesEngineErrorCodeSchema = z.enum([
  "INVALID_PROFILE_CONFIGURATION",
  "MODE_MISMATCH",
  "CATEGORY_NOT_IN_PROFILE",
  "NO_JUDGE_SHEETS",
  "DUPLICATE_JUDGE_SLOT",
  "SHEET_NOT_VALIDATED",
  "INCOMPLETE_SHEET",
  "MISSING_RUN",
  "UNKNOWN_CELL",
  "DUPLICATE_CELL",
  "UNKNOWN_PASS",
  "DUPLICATE_PASS",
  "UNKNOWN_DEDUCTION",
  "DEDUCTION_LIMIT_EXCEEDED",
  "MISSING_CRITERION",
  "UNKNOWN_CRITERION",
  "VALUE_OUT_OF_RANGE",
  "INVALID_STEP",
  "MISSING_DECLARED_PHRASES",
  "INVALID_PHRASE_COUNT",
  "DUPLICATE_PHRASE",
  "UNKNOWN_PHRASE",
  "UNKNOWN_PHRASE_CLASS",
  "MISSING_N2",
  "INVALID_TIMING",
  "UNKNOWN_PENALTY_DEFINITION",
  "INVALID_PENALTY_EVENT",
  "INVALID_CUSTOM_VALUE",
  "INVALID_FORMULA_MEASURE",
  "MISSING_JURY_DECISION",
]);

const judgeResultSchema = z.strictObject({
  judgeSlot: positiveIntegerSchema,
  components: z.record(textSchema, finiteNumberSchema),
  unitScores: z.record(textSchema, z.record(textSchema, finiteNumberSchema)),
  combined: finiteNumberSchema,
});

export const competitorStatusSchema = z.enum([
  "ranked",
  "eliminated",
  "forfeit",
  "withdrawn",
]);

export const competitorResultSchema = z.strictObject({
  status: competitorStatusSchema,
  warnings: z.array(rulesEngineWarningCodeSchema),
  judgeResults: z.array(judgeResultSchema),
  componentScores: z.record(textSchema, finiteNumberSchema),
  aggregatedJudgeScore: finiteNumberSchema.nullable(),
  excludedJudgeScores: z.array(finiteNumberSchema),
  combinedBeforePenalties: finiteNumberSchema.nullable(),
  combinedAfterFixedPenalties: finiteNumberSchema.nullable(),
  finalBeforeFinalPenalties: finiteNumberSchema.nullable(),
  finalScore: finiteNumberSchema.nullable(),
  fixedPenaltyPoints: finiteNumberSchema,
  penaltyPoints: finiteNumberSchema,
  bonusPoints: finiteNumberSchema,
  appliedPenaltyEventIds: z.array(textSchema),
  appliedBonusIds: z.array(textSchema),
});

export const rankingInputSchema = z.strictObject({
  entityId: textSchema,
  result: competitorResultSchema,
});
export const competitorStatusesSchema = z.record(
  textSchema,
  competitorStatusSchema,
);
export const juryDecisionsSchema = z.record(textSchema, finiteNumberSchema);
const tieBreakReasonSchema = z.strictObject({
  critere: textSchema,
  detail: textSchema,
});
export const rankingEntrySchema = z.strictObject({
  entityId: textSchema,
  rank: positiveIntegerSchema.nullable(),
  status: competitorStatusSchema,
  finalScore: finiteNumberSchema.nullable(),
  tieBreak: tieBreakReasonSchema.nullable(),
});

export function parseRulesProfile(value: unknown): RulesProfile {
  return rulesProfileSchema.parse(value) as RulesProfile;
}
