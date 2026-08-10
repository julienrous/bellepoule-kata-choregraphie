import type {
  ChoreoJudgeSheet,
  DeclaredPhrase,
  KataJudgeSheet,
  PenaltyEvent,
  TimingMeasures,
} from "../../src/rules/types.js";

const DEFAULT_KATA_PASS_COUNT = 6;
const deductionIds = [
  "form",
  "bladePath",
  "posture",
  "coordination",
  "placement",
] as const;

type DeductionId = (typeof deductionIds)[number];
type DeductionCounts = Partial<Record<DeductionId, number>>;
type KataRun1Cell = NonNullable<KataJudgeSheet["run1"]>["cells"][number];
type KataRun2Cell = NonNullable<KataJudgeSheet["run2"]>["cells"][number];
type KataConnection = NonNullable<
  KataJudgeSheet["run2"]
>["connections"][number];
type N1Values = readonly [actions: number, movements: number, gesture: number];
type N2Values = readonly [
  story: number,
  scenography: number,
  stageSpace: number,
  harmony: number,
  acting: number,
];

function kataCell(
  cellId: string,
  deductions: DeductionCounts = {},
  options: {
    missedPassIndexes?: readonly number[];
    passCount?: number;
  } = {},
): KataRun1Cell {
  const passCount = options.passCount ?? DEFAULT_KATA_PASS_COUNT;
  const missedPassIndexes = new Set(options.missedPassIndexes ?? []);
  const passes = Array.from({ length: passCount }, (_, index) => ({
    deductions: [] as { deductionId: string }[],
    missed: missedPassIndexes.has(index + 1),
    passIndex: index + 1,
  }));
  const scoreablePasses = passes.filter((pass) => !pass.missed);

  for (const deductionId of deductionIds) {
    const count = deductions[deductionId] ?? 0;
    for (let occurrence = 0; occurrence < count; occurrence += 1) {
      const targetPass = scoreablePasses[occurrence % scoreablePasses.length];
      if (targetPass === undefined) {
        throw new Error(`No scoreable pass is available in ${cellId}.`);
      }
      targetPass.deductions.push({ deductionId });
    }
  }

  return { cellId, passes };
}

function engagementCell(
  cellId: string,
  fluidity: number,
  interpretation: number,
  focus: number,
): KataRun2Cell {
  return {
    cellId,
    values: { fluidity, focus, interpretation },
  };
}

function engagementCellFromSpecifiedTotal(
  cellId: string,
  total: number,
): KataRun2Cell {
  // Sections 6.2 and 6.3 specify only per-cell totals, not their F/I/C split.
  const focus = Math.min(5, Math.floor(total / 5));
  const remaining = total - focus;
  const fluidity = Math.ceil(remaining / 2);
  const interpretation = remaining - fluidity;
  return engagementCell(cellId, fluidity, interpretation, focus);
}

function kataConnections(values: readonly number[]): KataConnection[] {
  return values.map((value, index) => ({
    afterCellId: `cell${index + 1}`,
    value,
  }));
}

function kataSheet(
  judgeSlot: number,
  run1Cells: KataRun1Cell[],
  run2Cells: KataRun2Cell[],
  connections: KataConnection[] = [],
): KataJudgeSheet {
  return {
    judgeSlot,
    run1: { cells: run1Cells },
    run2: { cells: run2Cells, connections },
    validated: true,
  };
}

function declaredPhrases(...classIds: readonly string[]): DeclaredPhrase[] {
  return classIds.map((classId, index) => ({
    classId,
    phraseIndex: index + 1,
  }));
}

function choreoSheet(
  judgeSlot: number,
  n1Values: readonly N1Values[],
  n2Values: N2Values,
): ChoreoJudgeSheet {
  const [story, scenography, stageSpace, harmony, acting] = n2Values;
  return {
    judgeSlot,
    n1: n1Values.map(([actions, movements, gesture], index) => ({
      missed: false,
      phraseIndex: index + 1,
      values: { actions, gesture, movements },
    })),
    n2: { acting, harmony, scenography, stageSpace, story },
    validated: true,
  };
}

export function createPenaltyEvent(
  id: string,
  defId: string,
  options: {
    customLabel?: string | null;
    customValue?: number | null;
    measure?: number | null;
    validatedByPresident?: boolean;
    vote?: { no: number; yes: number } | null;
  } = {},
): PenaltyEvent {
  return {
    customLabel: options.customLabel ?? null,
    customValue: options.customValue ?? null,
    defId,
    id,
    measure: options.measure ?? null,
    validatedByPresident: options.validatedByPresident ?? true,
    vote: options.vote ?? null,
  };
}

// SPEC-RULES.md section 6.1 — MARTIN Lea.
export const martinKataSheets: KataJudgeSheet[] = [
  kataSheet(
    1,
    [
      kataCell("cell1", { form: 1, placement: 1 }),
      kataCell("cell2", { bladePath: 1 }, { passCount: 4 }),
      kataCell("cell3"),
      kataCell("cell4", { coordination: 1, posture: 1 }),
      kataCell("cell5", { bladePath: 1, form: 1 }),
      kataCell("cell6", { placement: 1 }),
    ],
    [
      engagementCell("cell1", 8, 7, 4),
      engagementCell("cell2", 7, 7, 4),
      engagementCell("cell3", 9, 8, 5),
      engagementCell("cell4", 8, 8, 4),
      engagementCell("cell5", 7, 6, 3),
      engagementCell("cell6", 8, 7, 4),
    ],
    kataConnections([2, 1, 2, 2, 1]),
  ),
  kataSheet(
    2,
    [
      kataCell("cell1", { bladePath: 1 }),
      kataCell("cell2", { posture: 1 }, { passCount: 4 }),
      kataCell("cell3", { placement: 1 }),
      kataCell("cell4"),
      kataCell("cell5", { form: 1, posture: 1 }),
      kataCell("cell6", { form: 1 }),
    ],
    [
      engagementCell("cell1", 8, 8, 4),
      engagementCell("cell2", 8, 7, 4),
      engagementCell("cell3", 9, 9, 5),
      engagementCell("cell4", 8, 9, 4),
      engagementCell("cell5", 7, 7, 3),
      engagementCell("cell6", 8, 8, 4),
    ],
    kataConnections([2, 2, 2, 2, 2]),
  ),
  kataSheet(
    3,
    [
      kataCell("cell1", { form: 1, placement: 1, posture: 1 }),
      kataCell("cell2", { bladePath: 1 }, { passCount: 4 }),
      kataCell("cell3", { placement: 1 }),
      kataCell("cell4", { coordination: 1 }),
      kataCell("cell5", { bladePath: 1, form: 1, posture: 1 }),
      kataCell("cell6", { placement: 1, posture: 1 }),
    ],
    [
      engagementCell("cell1", 7, 7, 4),
      engagementCell("cell2", 7, 6, 4),
      engagementCell("cell3", 8, 8, 5),
      engagementCell("cell4", 7, 8, 4),
      engagementCell("cell5", 6, 6, 3),
      engagementCell("cell6", 7, 7, 4),
    ],
    kataConnections([1, 1, 2, 1, 1]),
  ),
];

export const martinPenaltyEvents: PenaltyEvent[] = [
  createPenaltyEvent("10000000-0000-4000-8000-000000000001", "areaExit"),
  createPenaltyEvent("10000000-0000-4000-8000-000000000002", "lateCall"),
];

// SPEC-RULES.md section 6.2 — DURAND Hugo.
export const durandKataSheets: KataJudgeSheet[] = [
  kataSheet(
    1,
    [
      kataCell("cell1"),
      kataCell(
        "cell2",
        { placement: 1, posture: 1 },
        { missedPassIndexes: [3], passCount: 4 },
      ),
      kataCell("cell3", { bladePath: 1 }),
      kataCell("cell4"),
      kataCell("cell5", { posture: 1 }),
      kataCell("cell6", { placement: 1 }),
    ],
    [17, 14, 17, 18, 16, 17].map((total, index) =>
      engagementCellFromSpecifiedTotal(`cell${index + 1}`, total),
    ),
  ),
  kataSheet(
    2,
    [
      kataCell("cell1", { placement: 1 }),
      kataCell(
        "cell2",
        { posture: 1 },
        { missedPassIndexes: [3], passCount: 4 },
      ),
      kataCell("cell3", { form: 1 }),
      kataCell("cell4"),
      kataCell("cell5", { posture: 1 }),
      kataCell("cell6"),
    ],
    [17, 15, 18, 18, 17, 17].map((total, index) =>
      engagementCellFromSpecifiedTotal(`cell${index + 1}`, total),
    ),
  ),
  kataSheet(
    3,
    [
      kataCell("cell1"),
      kataCell(
        "cell2",
        { bladePath: 1 },
        { missedPassIndexes: [3], passCount: 4 },
      ),
      kataCell("cell3", { bladePath: 1 }),
      kataCell("cell4", { placement: 1 }),
      kataCell("cell5", { placement: 1, posture: 1 }),
      kataCell("cell6"),
    ],
    [16, 14, 17, 17, 16, 16].map((total, index) =>
      engagementCellFromSpecifiedTotal(`cell${index + 1}`, total),
    ),
  ),
];

export const durandPenaltyEvents: PenaltyEvent[] = [
  createPenaltyEvent("10000000-0000-4000-8000-000000000003", "missedGesture"),
];

// SPEC-RULES.md section 6.3 — PETIT Yann.
export const petitKataSheets: KataJudgeSheet[] = [
  kataSheet(
    1,
    [
      kataCell("cell1", {
        bladePath: 1,
        coordination: 1,
        form: 1,
        placement: 1,
        posture: 1,
      }),
      kataCell("cell2", {
        bladePath: 4,
        coordination: 2,
        form: 5,
        posture: 2,
      }),
      kataCell("cell3", { bladePath: 1 }),
      kataCell("cell4"),
      kataCell("cell5", { bladePath: 2 }),
      kataCell("cell6", { posture: 1 }),
    ],
    [15, 10, 14, 16, 13, 13].map((total, index) =>
      engagementCellFromSpecifiedTotal(`cell${index + 1}`, total),
    ),
  ),
  kataSheet(
    2,
    [
      kataCell("cell1", { bladePath: 1, form: 1 }),
      kataCell("cell2", {
        bladePath: 3,
        form: 5,
        placement: 1,
        posture: 2,
      }),
      kataCell("cell3", { placement: 1, posture: 1 }),
      kataCell("cell4", { placement: 1 }),
      kataCell("cell5", { form: 1 }),
      kataCell("cell6", { bladePath: 1 }),
    ],
    [16, 12, 15, 17, 14, 16].map((total, index) =>
      engagementCellFromSpecifiedTotal(`cell${index + 1}`, total),
    ),
  ),
];

export const petitPenaltyEvents: PenaltyEvent[] = [];

// SPEC-RULES.md section 6.4 — Alpha.
export const alphaDeclaredPhrases = declaredPhrases(
  "simple",
  "simple",
  "complex",
  "complex",
  "advanced",
  "advanced",
);

export const alphaChoreoSheets: ChoreoJudgeSheet[] = [
  choreoSheet(
    1,
    [
      [3, 2, 4],
      [2, 2, 3],
      [3, 2, 4],
      [2, 3, 4],
      [3, 3, 4],
      [3, 3, 3],
    ],
    [1.75, 1.5, 1.75, 1.5, 1.5],
  ),
  choreoSheet(
    2,
    [
      [2, 2, 4],
      [3, 2, 3],
      [3, 3, 3],
      [2, 3, 3],
      [3, 2, 4],
      [3, 3, 4],
    ],
    [1.5, 1.5, 1.5, 1.5, 1.5],
  ),
  choreoSheet(
    3,
    [
      [3, 3, 3],
      [3, 2, 4],
      [3, 3, 4],
      [2, 3, 4],
      [3, 3, 3],
      [3, 2, 4],
    ],
    [1.75, 1.75, 1.75, 1.75, 1.5],
  ),
  choreoSheet(
    4,
    [
      [2, 3, 3],
      [2, 2, 4],
      [3, 2, 4],
      [3, 3, 3],
      [3, 3, 4],
      [2, 3, 4],
    ],
    [1.5, 1.5, 1.75, 1.75, 1.5],
  ),
  choreoSheet(
    5,
    [
      [3, 2, 4],
      [2, 3, 4],
      [2, 2, 4],
      [3, 3, 3],
      [3, 2, 4],
      [2, 3, 4],
    ],
    [1.25, 1.25, 1.5, 1.5, 1.5],
  ),
  choreoSheet(
    6,
    [
      [3, 3, 4],
      [3, 3, 4],
      [3, 3, 4],
      [3, 3, 4],
      [3, 3, 4],
      [3, 3, 4],
    ],
    [2, 1.75, 2, 1.75, 2],
  ),
  choreoSheet(
    7,
    [
      [2, 3, 3],
      [2, 3, 3],
      [2, 3, 3],
      [2, 3, 3],
      [2, 3, 3],
      [2, 3, 3],
    ],
    [1.25, 1.25, 1.5, 1.25, 1.25],
  ),
];

export const alphaPenaltyEvents: PenaltyEvent[] = [
  createPenaltyEvent(
    "10000000-0000-4000-8000-000000000004",
    "overDurationCard",
    {
      measure: 12,
      vote: { no: 2, yes: 5 },
    },
  ),
  createPenaltyEvent(
    "10000000-0000-4000-8000-000000000005",
    "accidentalContact",
    { vote: { no: 3, yes: 4 } },
  ),
  createPenaltyEvent("10000000-0000-4000-8000-000000000006", "greenCard", {
    vote: { no: 2, yes: 5 },
  }),
];

export const alphaTiming: TimingMeasures = {
  oppositionSeconds: 155,
  performanceSeconds: 252,
  runId: "performance",
};

// SPEC-RULES.md section 6.4 — Beta.
export const betaDeclaredPhrases = declaredPhrases(
  "simple",
  "complex",
  "complex",
  "advanced",
  "advanced",
);

export const betaChoreoSheets: ChoreoJudgeSheet[] = [
  choreoSheet(
    1,
    [
      [3, 2, 4],
      [2, 2, 4],
      [3, 2, 4],
      [3, 3, 3],
      [2, 3, 3],
    ],
    [1.25, 1.25, 1.25, 1, 1.25],
  ),
  choreoSheet(
    2,
    [
      [2, 3, 3],
      [3, 2, 4],
      [2, 2, 4],
      [2, 3, 4],
      [3, 3, 3],
    ],
    [1.25, 1.25, 1.25, 1.25, 1.25],
  ),
  choreoSheet(
    3,
    [
      [2, 3, 4],
      [3, 3, 3],
      [3, 2, 4],
      [2, 3, 3],
      [3, 2, 4],
    ],
    [1.25, 1, 1.25, 1.25, 1],
  ),
  choreoSheet(
    4,
    [
      [3, 3, 4],
      [3, 2, 4],
      [2, 3, 4],
      [3, 3, 3],
      [3, 2, 4],
    ],
    [1.5, 1.5, 1.5, 1.25, 1.5],
  ),
  choreoSheet(
    5,
    [
      [2, 3, 3],
      [2, 2, 4],
      [3, 2, 3],
      [2, 2, 4],
      [2, 3, 3],
    ],
    [1, 0.75, 1, 0.75, 1],
  ),
  choreoSheet(
    6,
    [
      [3, 2, 4],
      [2, 3, 4],
      [2, 2, 4],
      [3, 3, 3],
      [2, 3, 3],
    ],
    [1.25, 1.25, 1.5, 1.25, 1.25],
  ),
  choreoSheet(
    7,
    [
      [2, 2, 4],
      [2, 3, 3],
      [3, 2, 4],
      [3, 2, 3],
      [2, 3, 4],
    ],
    [1.25, 1.25, 1.25, 1, 1.25],
  ),
];

export const betaPenaltyEvents: PenaltyEvent[] = [
  createPenaltyEvent("10000000-0000-4000-8000-000000000007", "greenCard", {
    vote: { no: 4, yes: 3 },
  }),
];

export const betaTiming: TimingMeasures = {
  oppositionSeconds: 140,
  performanceSeconds: 228,
  runId: "performance",
};

// SPEC-RULES.md section 6.5 — Gamma.
export const gammaDeclaredPhrases = declaredPhrases(
  "simple",
  "complex",
  "advanced",
  "advanced",
);

export const gammaChoreoSheets: ChoreoJudgeSheet[] = [
  choreoSheet(
    1,
    [
      [2, 2, 4],
      [3, 2, 4],
      [3, 3, 3],
      [2, 3, 3],
    ],
    [1.5, 1.25, 1.25, 1.25, 1.25],
  ),
  choreoSheet(
    2,
    [
      [3, 2, 4],
      [2, 3, 3],
      [2, 2, 4],
      [3, 3, 3],
    ],
    [1.5, 1.25, 1.5, 1.25, 1.25],
  ),
  choreoSheet(
    3,
    [
      [2, 3, 3],
      [2, 2, 4],
      [3, 2, 4],
      [2, 3, 4],
    ],
    [1.25, 1.25, 1.25, 1.25, 1.25],
  ),
];

export const gammaPenaltyEvents: PenaltyEvent[] = [
  createPenaltyEvent(
    "10000000-0000-4000-8000-000000000008",
    "missingOppositionCard",
    { measure: 4, vote: { no: 1, yes: 2 } },
  ),
];

export const gammaTiming: TimingMeasures = {
  oppositionSeconds: 138,
  performanceSeconds: 300,
  runId: "performance",
};

// SPEC-RULES.md section 6.5 — Delta.
export const deltaDeclaredPhrases = declaredPhrases(
  "complex",
  "complex",
  "complex",
  "advanced",
  "simple",
);

export const deltaChoreoSheets: ChoreoJudgeSheet[] = [
  choreoSheet(
    1,
    [
      [2, 2, 4],
      [2, 3, 3],
      [3, 2, 3],
      [2, 2, 4],
      [2, 3, 3],
    ],
    [1.25, 1.25, 1.25, 1, 1.25],
  ),
  choreoSheet(
    2,
    [
      [2, 3, 3],
      [3, 2, 4],
      [2, 2, 4],
      [2, 3, 3],
      [3, 3, 3],
    ],
    [1, 1.25, 1, 1, 1.25],
  ),
  choreoSheet(
    3,
    [
      [3, 2, 4],
      [2, 2, 4],
      [2, 3, 3],
      [3, 3, 3],
      [2, 2, 4],
    ],
    [1.25, 1, 1.25, 1, 1.25],
  ),
];

export const deltaPenaltyEvents: PenaltyEvent[] = [];

export const deltaTiming: TimingMeasures = {
  oppositionSeconds: 152,
  performanceSeconds: 290,
  runId: "performance",
};

// SPEC-RULES.md section 6.6 — Echo.
export const echoDeclaredPhrases = declaredPhrases(
  "complex",
  "complex",
  "advanced",
  "advanced",
);

export const echoChoreoSheets: ChoreoJudgeSheet[] = [
  choreoSheet(
    1,
    [
      [3, 2, 4],
      [2, 3, 4],
      [3, 3, 3],
      [2, 2, 4],
    ],
    [1.25, 1.25, 1.25, 1, 1.25],
  ),
  choreoSheet(
    2,
    [
      [2, 3, 3],
      [3, 2, 4],
      [2, 2, 4],
      [3, 3, 3],
    ],
    [1.25, 1, 1.25, 1, 1.25],
  ),
];

export const echoPenaltyEvents: PenaltyEvent[] = [];

export const echoTiming: TimingMeasures = {
  oppositionSeconds: null,
  performanceSeconds: null,
  runId: "performance",
};

// SPEC-RULES.md section 6.6 — Foxtrot.
export const foxtrotDeclaredPhrases = declaredPhrases(
  "simple",
  "simple",
  "complex",
  "advanced",
  "advanced",
);

export const foxtrotChoreoSheets: ChoreoJudgeSheet[] = [
  choreoSheet(
    1,
    [
      [3, 2, 4],
      [3, 3, 4],
      [2, 3, 4],
      [3, 3, 3],
      [3, 2, 4],
    ],
    [1.25, 1.25, 1.25, 1.25, 1.25],
  ),
  choreoSheet(
    2,
    [
      [2, 2, 4],
      [3, 2, 4],
      [2, 3, 4],
      [3, 3, 3],
      [2, 3, 3],
    ],
    [1.25, 1.25, 1.25, 1.25, 1.25],
  ),
];

export const foxtrotPenaltyEvents: PenaltyEvent[] = [];

export const foxtrotTiming: TimingMeasures = {
  oppositionSeconds: null,
  performanceSeconds: null,
  runId: "performance",
};
