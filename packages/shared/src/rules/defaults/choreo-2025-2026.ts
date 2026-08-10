import type {
  CardDef,
  CriterionDef,
  EventCategory,
  RulesProfile,
  UnscoredRoleDef,
} from "../types.js";

const unscoredRoles: UnscoredRoleDef[] = [
  { id: "extra", label: "Figurant", maxCount: null },
  { id: "stageAssistant", label: "Assistant plateau", maxCount: 2 },
];

function teamCategory(
  id: string,
  label: string,
  minCompetitors: number,
  maxCompetitors: number,
  minSeconds: number,
  maxSeconds: number,
  slotSeconds: number,
  opposition: {
    countedFromCombatants: number;
    graceSeconds: number;
    minPercentOfPerformance: number;
  } | null,
): EventCategory {
  return {
    id,
    label,
    entity: {
      kind: "team",
      minCompetitors,
      maxCompetitors,
      requiresCaptain: true,
      singleClub: true,
      unscoredRoles: unscoredRoles.map((role) => ({ ...role })),
    },
    timing: [
      {
        runId: "performance",
        label: "Performance",
        minSeconds,
        maxSeconds,
        slotSeconds,
        opposition,
      },
    ],
  };
}

function levelsCriterion(
  id: string,
  label: string,
  max: number,
  values: readonly number[],
): CriterionDef {
  const labels = ["Faible", "Correct", "Bon"];
  return {
    id,
    label,
    max,
    input: {
      kind: "levels",
      levels: values.map((value, index) => ({
        label: labels[index] ?? String(value),
        value,
      })),
    },
  };
}

function pointsCard(
  id: string,
  color: "yellow" | "red",
  label: string,
  value: number,
): CardDef {
  return {
    id,
    color,
    label,
    effect: { kind: "points", value },
    appliesTo: "final",
    requiresVote: true,
    enabled: true,
    maxOccurrences: null,
  };
}

function eliminationCard(id: string, label: string): CardDef {
  return {
    id,
    color: "black",
    label,
    effect: { kind: "elimination" },
    appliesTo: "final",
    requiresVote: true,
    enabled: true,
    maxOccurrences: null,
  };
}

export const CHOREO_2025_2026_PROFILE = {
  schemaVersion: 1,
  id: "22222222-2222-4222-8222-222222222222",
  name: "Chorégraphie 2025-2026",
  season: "2025-2026",
  mode: "choreo",
  sourceRegulation: "Livret 4 v.Sept25",
  revision: 1,
  builtin: true,
  configurable: [
    "components[n1].criteria",
    "units.missedUnitPolicy",
    "formulaPenalties[missingOpposition].unit",
    "formulaPenalties[overDuration].unit",
    "formulaPenalties[underDuration]",
    "categories[ensemble].timing[performance].slotSeconds",
    "categories[ensemble].timing[performance].opposition",
    "tieBreak[].aggregation",
    "vote.majority",
    "vote.presidentVotes",
    "vote.exemptCardIds",
    "judging.trimmedMeanMinJury",
    "combination.finalFloorZero",
    "bonuses[greenCard].maxOccurrences",
  ],
  categories: [
    teamCategory("duel", "Duel", 2, 2, 120, 240, 600, {
      countedFromCombatants: 2,
      graceSeconds: 5,
      minPercentOfPerformance: 60,
    }),
    teamCategory("battle", "Bataille", 3, 6, 240, 420, 780, {
      countedFromCombatants: 3,
      graceSeconds: 5,
      minPercentOfPerformance: 50,
    }),
    teamCategory("ensemble", "Mouvement d’ensemble", 3, 8, 150, 210, 780, null),
  ],
  units: {
    kind: "declaredPhrases",
    minPhrases: null,
    maxPhrases: null,
    classes: [
      { id: "simple", label: "Simple", weight: 0.8 },
      { id: "complex", label: "Complexe", weight: 0.9 },
      { id: "advanced", label: "Avancée", weight: 1 },
    ],
    missedUnitPolicy: "scoreZero",
  },
  components: [
    {
      id: "n1",
      label: "Note technique",
      runId: "performance",
      weight: 20,
      kind: "perUnitGrid",
      per: "phrase",
      criteria: [
        levelsCriterion(
          "actions",
          "Actions (offensives, défensives, contre-offensives, composées)",
          3,
          [1, 2, 3],
        ),
        levelsCriterion("movements", "Mouvements (déplacements)", 3, [1, 2, 3]),
        levelsCriterion(
          "gesture",
          "Gestuelle (sécuritaire, lisible, logique)",
          4,
          [2, 3, 4],
        ),
      ],
      applyClassWeight: true,
      aggregate: "mean",
      coefficient: 2,
    },
    {
      id: "n2",
      label: "Note artistique",
      runId: "performance",
      weight: 10,
      kind: "additiveGrid",
      per: "performance",
      criteria: [
        {
          id: "story",
          label: "Compréhension de l’histoire et de son développement",
          max: 2,
          input: { kind: "step", stepValue: 0.25, min: 0 },
        },
        {
          id: "scenography",
          label: "Scénographie",
          max: 2,
          input: { kind: "step", stepValue: 0.25, min: 0 },
        },
        {
          id: "stageSpace",
          label: "Gestion de l’espace scénique",
          max: 2,
          input: { kind: "step", stepValue: 0.25, min: 0 },
        },
        {
          id: "harmony",
          label: "Harmonie entre les combattants",
          max: 2,
          input: { kind: "step", stepValue: 0.25, min: 0 },
        },
        {
          id: "acting",
          label: "Interprétation",
          max: 2,
          input: { kind: "step", stepValue: 0.25, min: 0 },
        },
      ],
      optionalCriteria: [],
      normalization: "none",
    },
  ],
  judging: {
    jurySize: {
      regional: { min: 2, max: 4 },
      national: { min: 6, max: 8 },
    },
    aggregation: { regional: "mean", national: "trimmedMean" },
    trimmedMeanMinJury: 4,
    aggregationStage: "onCombined",
  },
  combination: {
    formula: "weightedSum",
    combinedScaleMax: 30,
    finalScale: null,
    combinedFloorZero: false,
    finalFloorZero: true,
  },
  fixedPenalties: [],
  cards: [
    pointsCard(
      "accidentalContact",
      "yellow",
      "Contact jugé involontaire",
      -0.5,
    ),
    pointsCard(
      "setupOvertime",
      "yellow",
      "Dépassement du temps de montage/démontage",
      -0.5,
    ),
    pointsCard(
      "lateCall",
      "yellow",
      "Retard à l’appel sur scène ou sur la zone",
      -0.5,
    ),
    pointsCard(
      "accidentalExit",
      "yellow",
      "Sortie involontaire, même partielle, de l’espace scénique pendant la phrase d’armes",
      -0.5,
    ),
    pointsCard(
      "bladeGrab",
      "yellow",
      "Saisie de l’arme par la lame allumée",
      -0.5,
    ),
    pointsCard(
      "propExit",
      "red",
      "Sortie non maîtrisée ou côté public d’un élément scénique ou d’une arme",
      -1,
    ),
    pointsCard("extraTouchesWeapon", "red", "Figurant touchant une arme", -1),
    pointsCard("dangerousExecution", "red", "Exécution jugée dangereuse", -1),
    pointsCard("nonCompliantOutfit", "red", "Tenue non conforme", -1),
    {
      id: "overDurationCard",
      color: "red",
      label: "Non-respect de la durée de la performance",
      effect: { kind: "formula", formulaPenaltyId: "overDuration" },
      appliesTo: "final",
      requiresVote: true,
      enabled: true,
      maxOccurrences: null,
    },
    {
      id: "missingOppositionCard",
      color: "red",
      label: "Non-respect du temps d’opposition",
      effect: { kind: "formula", formulaPenaltyId: "missingOpposition" },
      appliesTo: "final",
      requiresVote: true,
      enabled: true,
      maxOccurrences: null,
    },
    pointsCard("invalidClaim", "red", "Réclamation invalidée", -1),
    eliminationCard("injury", "Blessure causée lors de l’exécution"),
    eliminationCard(
      "assistantIntervention",
      "Intervention d’un assistant plateau dans la chorégraphie",
    ),
    eliminationCard(
      "unsportsmanlike",
      "Faute contre l’esprit sportif, absence de salut",
    ),
    eliminationCard(
      "stageAbandon",
      "Abandon de l’espace scénique sans autorisation",
    ),
  ],
  formulaPenalties: [
    {
      id: "overDuration",
      label: "Dépassement de la durée maximale",
      input: "overDurationSeconds",
      pointsPerUnit: -1,
      unit: { kind: "startedSlice", sliceSeconds: 10 },
      cardColor: "red",
      appliesTo: "final",
      requiresVote: true,
    },
    {
      id: "underDuration",
      label: "Durée minimale non atteinte",
      input: "underDurationSeconds",
      pointsPerUnit: -1,
      unit: { kind: "startedSlice", sliceSeconds: 10 },
      cardColor: "red",
      appliesTo: "final",
      requiresVote: true,
    },
    {
      id: "missingOpposition",
      label: "Temps d’opposition insuffisant",
      input: "missingOppositionPercent",
      pointsPerUnit: -1,
      unit: { kind: "startedPercent" },
      cardColor: "red",
      appliesTo: "final",
      requiresVote: true,
    },
  ],
  bonuses: [
    {
      id: "greenCard",
      color: "green",
      label: "Carton vert",
      value: 0.5,
      appliesTo: "final",
      requiresVote: true,
      maxOccurrences: 1,
    },
  ],
  vote: {
    votedEvents: ["cards", "formulaPenalties", "bonuses"],
    presidentVotes: false,
    majority: "strictOverHalf",
    exemptCardIds: [],
  },
  tieBreak: [
    { kind: "noPenalty" },
    { kind: "hasBonus", bonusId: "greenCard" },
    { kind: "componentScore", componentId: "n1", aggregation: "mean" },
    { kind: "componentScore", componentId: "n2", aggregation: "mean" },
    { kind: "juryDecision" },
  ],
  rounding: {
    intermediate: "none",
    displayDecimals: 2,
    displayRounding: "halfUp",
    tieEpsilon: 1e-9,
  },
} satisfies RulesProfile;
