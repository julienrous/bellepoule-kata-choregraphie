import { z } from "zod";

import { rulesProfileSchema } from "../rules/schemas.js";
import type { Mode, RulesProfile } from "../rules/types.js";
import type {
  ChoreoProject,
  CompetitionState,
  Competitor,
  CompetitorInput,
  EntityStatus,
  Role,
  RunId,
  ScorePatch,
  SlotId,
  Team,
  TimerId,
  VoteSubject,
} from "./state.js";

export const PROTOCOL_VERSION = 1 as const;

type DeclaredTableCommand =
  | {
      kind: "CREATE_COMPETITION";
      name: string;
      mode: Mode;
      category: string;
      date: string;
      level: "regional" | "national";
      judgesCount: number;
      presidentScores?: boolean;
    }
  | { kind: "LOAD_COMPETITION"; competitionId: string }
  | {
      kind: "UPDATE_COMPETITION";
      name?: string;
      category?: string;
      date?: string;
      level?: "regional" | "national";
      judgesCount?: number;
      presidentScores?: boolean;
      exportMeta?: CompetitionState["info"]["exportMeta"];
    }
  | { kind: "ASSIGN_RULES_PROFILE"; profile: RulesProfile }
  | { kind: "IMPORT_COMPETITORS"; competitors: CompetitorInput[] }
  | { kind: "UPSERT_COMPETITOR"; competitor: Competitor }
  | { kind: "REMOVE_COMPETITOR"; competitorId: string }
  | { kind: "UPSERT_TEAM"; team: Team }
  | { kind: "REMOVE_TEAM"; teamId: string }
  | { kind: "SET_CHOREO_PROJECT"; teamId: string; project: ChoreoProject }
  | { kind: "SET_CELL_ORDER"; competitorId: string; cellIds: string[] }
  | {
      kind: "SET_DECLARED_CONNECTIONS";
      competitorId: string;
      afterCellIds: string[];
    }
  | { kind: "SET_RUNNING_ORDER"; run: RunId; entityIds: string[] }
  | {
      kind: "SET_COMPETITOR_STATUS";
      entityId: string;
      status: EntityStatus;
      reason?: string;
    }
  | { kind: "START_RUN" | "PAUSE_RUN" | "END_RUN"; run: RunId }
  | {
      kind: "START_PASSAGE" | "PAUSE_PASSAGE" | "END_PASSAGE";
      passageId: string;
    }
  | { kind: "TIMER_START" | "TIMER_STOP" | "TIMER_RESET"; timer: TimerId }
  | { kind: "TIMER_ADJUST"; timer: TimerId; deltaMs: number }
  | {
      kind: "SET_RECORDED_TIMES";
      passageId: string;
      durationMs?: number;
      performanceMs?: number;
      oppositionMs?: number;
    }
  | { kind: "SET_CURRENT_PHRASE"; passageId: string; phraseIndex: number }
  | {
      kind: "PROPOSE_CARD";
      entityId: string;
      passageId: string | null;
      card: "yellow" | "red" | "black" | "green";
      reasonCode: string;
      count?: number;
      note?: string;
    }
  | {
      kind: "PROPOSE_FIXED_PENALTY";
      entityId: string;
      passageId: string | null;
      penaltyId: string;
      count?: number;
      note?: string;
    }
  | {
      kind: "CORRECT_SCORE";
      judgeSlotId: SlotId;
      passageId: string;
      patch: ScorePatch;
      reason: string;
    }
  | { kind: "PUBLISH_RESULT"; passageId: string }
  | { kind: "FREE_SLOT"; slotId: SlotId }
  | { kind: "REGENERATE_ACCESS_CODE" }
  | { kind: "START_DEMO"; mode: Mode; seed?: number }
  | { kind: "EXIT_DEMO" };

type DeclaredCommand =
  | DeclaredTableCommand
  | {
      kind: "CLAIM_SLOT";
      slotId: SlotId;
      displayName?: string;
      force?: boolean;
    }
  | {
      kind: "SUBMIT_DEDUCTION";
      passageId: string;
      cellId: string;
      passIndex: number;
      criterionId: string;
    }
  | { kind: "UNDO_LAST_DEDUCTION"; passageId: string }
  | {
      kind: "REMOVE_DEDUCTION";
      passageId: string;
      deductionId: string;
    }
  | {
      kind: "MARK_PASS_MISSED" | "UNMARK_PASS_MISSED";
      passageId: string;
      cellId: string;
      passIndex: number;
    }
  | {
      kind: "SET_ENGAGEMENT_SCORE";
      passageId: string;
      cellId: string;
      criterionId: string;
      value: number;
    }
  | {
      kind: "SET_CONNECTION_SCORE";
      passageId: string;
      cellId: string;
      value: number | "not-evaluated";
    }
  | {
      kind: "SET_PHRASE_SCORE";
      passageId: string;
      phraseIndex: number;
      criterionId: string;
      value: number;
    }
  | {
      kind: "SET_ARTISTIC_SCORE";
      passageId: string;
      criterionId: string;
      value: number;
    }
  | {
      kind: "MARK_PHRASE_MISSED" | "UNMARK_PHRASE_MISSED";
      passageId: string;
      phraseIndex: number;
    }
  | { kind: "VALIDATE_SCORESHEET"; passageId: string }
  | {
      kind: "RESOLVE_PROPOSAL";
      proposalId: string;
      decision: "validated" | "rejected";
    }
  | {
      kind: "ADD_CUSTOM_CARD";
      entityId: string;
      passageId: string | null;
      card: "yellow" | "red" | "black";
      customLabel: string;
      value?: number;
      count?: number;
    }
  | { kind: "OPEN_VOTE"; subject: VoteSubject }
  | {
      kind: "CAST_VOTE";
      voteId: string;
      choice: "for" | "against" | "abstain";
    }
  | { kind: "CLOSE_VOTE"; voteId: string; cancel?: boolean };

type DeclaredClientMessage =
  | {
      type: "HELLO";
      protocolVersion: 1;
      role: Role;
      token?: string;
      accessCode?: string;
    }
  | { type: "CMD"; cmdId: string; cmd: Command }
  | { type: "PONG" }
  | { type: "RESYNC" };

export type ErrorCode =
  | "PROTOCOL_VERSION_MISMATCH"
  | "MALFORMED_MESSAGE"
  | "NOT_AUTHENTICATED"
  | "INVALID_ACCESS_CODE"
  | "INVALID_TOKEN"
  | "ROLE_FORBIDDEN"
  | "SLOT_TAKEN"
  | "SLOT_REVOKED"
  | "SLOT_NOT_CLAIMED"
  | "NO_COMPETITION"
  | "WRONG_MODE"
  | "BAD_STATE"
  | "UNKNOWN_TARGET"
  | "OUT_OF_RANGE"
  | "SHEET_VALIDATED"
  | "SHEET_INCOMPLETE"
  | "NOTHING_TO_UNDO"
  | "VOTE_ALREADY_OPEN"
  | "VOTE_NOT_OPEN"
  | "PERSIST_FAILED";

export type ServerMessage =
  | {
      type: "WELCOME";
      protocolVersion: 1;
      token: string;
      role: Role;
      slotId: SlotId | null;
      revision: number;
      state: CompetitionState | null;
      serverTimeMs: number;
      accessCode?: string;
    }
  | { type: "STATE"; revision: number; state: CompetitionState }
  | { type: "RESET"; revision: number }
  | { type: "ACK"; cmdId: string; revision: number }
  | { type: "ERROR"; cmdId?: string; code: ErrorCode; message: string }
  | { type: "PING"; serverTimeMs: number };

const text = z.string().min(1);
const nullableText = z.string().nullable();
const finite = z.number().finite();
const nonNegativeInteger = z.number().int().nonnegative();
const roleSchema = z.enum(["table", "judge", "president", "public"]);
const runSchema = z.enum(["run1", "run2"]);
const timerSchema = z.enum(["passage", "performance", "opposition"]);
const entityStatusSchema = z.enum([
  "active",
  "eliminated",
  "forfeit",
  "withdrawn",
]);

const competitorInputSchema = z.strictObject({
  lastName: text,
  firstName: z.string(),
  license: nullableText,
  club: nullableText,
  ligue: nullableText,
  birthDate: nullableText,
  sex: z.enum(["M", "F"]).nullable(),
  nation: nullableText,
});
const competitorSchema = competitorInputSchema.extend({
  id: text,
  status: entityStatusSchema,
});
const teamMemberSchema = z.strictObject({
  id: text,
  lastName: text,
  firstName: z.string(),
  license: nullableText,
  role: z.enum(["competitor", "extra", "stageAssistant"]),
  isCaptain: z.boolean(),
});
const teamSchema = z.strictObject({
  id: text,
  name: text,
  club: nullableText,
  members: z.array(teamMemberSchema),
  status: entityStatusSchema,
});
const choreoProjectSchema = z.strictObject({
  title: nullableText,
  phrases: z.array(
    z.strictObject({
      index: nonNegativeInteger,
      label: nullableText,
      classification: z.enum(["simple", "complex", "advanced"]),
    }),
  ),
  announcedPerformanceMs: finite.nonnegative().nullable(),
  announcedOppositionMs: finite.nonnegative().nullable(),
  notes: nullableText,
});
const exportMetaSchema = z.strictObject({
  qualificative: z.boolean().optional(),
  lieu: z.string().optional(),
  ligueOrganisatrice: z.string().optional(),
  idExtranetFfe: z.string().optional(),
  dtReferentAsl: z.string().optional(),
  sexe: z.enum(["mixte", "H", "F"]).optional(),
  titreLong: z.string().optional(),
  xmlWeaponCode: z.string().optional(),
  fffStatusCodes: z
    .strictObject({ ranked: z.string(), unranked: z.string() })
    .optional(),
  xmlStatusCodes: z
    .strictObject({
      ranked: z.string(),
      unranked: z.string(),
      withdrawn: z.string(),
      forfeit: z.string(),
      eliminated: z.string(),
    })
    .optional(),
  fffOmitEliminated: z.boolean().optional(),
});

const scorePatchSchema = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("ADD_DEDUCTION"),
    cellId: text,
    passIndex: nonNegativeInteger,
    criterionId: text,
  }),
  z.strictObject({ op: z.literal("REMOVE_DEDUCTION"), deductionId: text }),
  z.strictObject({
    op: z.literal("SET_PASS_MISSED"),
    cellId: text,
    passIndex: nonNegativeInteger,
    missed: z.boolean(),
  }),
  z.strictObject({
    op: z.literal("SET_ENGAGEMENT"),
    cellId: text,
    criterionId: text,
    value: finite,
  }),
  z.strictObject({
    op: z.literal("SET_CONNECTION"),
    cellId: text,
    value: z.union([finite, z.literal("not-evaluated")]),
  }),
  z.strictObject({
    op: z.literal("SET_PHRASE_SCORE"),
    phraseIndex: nonNegativeInteger,
    criterionId: text,
    value: finite,
  }),
  z.strictObject({
    op: z.literal("SET_PHRASE_MISSED"),
    phraseIndex: nonNegativeInteger,
    missed: z.boolean(),
  }),
  z.strictObject({
    op: z.literal("SET_ARTISTIC"),
    criterionId: text,
    value: finite,
  }),
]);
const voteSubjectSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("greenCard"), passageId: text }),
  z.strictObject({ kind: z.literal("penalty"), proposalId: text }),
]);

export const commandSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("CREATE_COMPETITION"),
    name: text,
    mode: z.enum(["kata", "choreo"]),
    category: text,
    date: text,
    level: z.enum(["regional", "national"]),
    judgesCount: z.number().int().positive(),
    presidentScores: z.boolean().optional(),
  }),
  z.strictObject({ kind: z.literal("LOAD_COMPETITION"), competitionId: text }),
  z.strictObject({
    kind: z.literal("UPDATE_COMPETITION"),
    name: z.string().optional(),
    category: z.string().optional(),
    date: z.string().optional(),
    level: z.enum(["regional", "national"]).optional(),
    judgesCount: z.number().int().positive().optional(),
    presidentScores: z.boolean().optional(),
    exportMeta: exportMetaSchema.optional(),
  }),
  z.strictObject({
    kind: z.literal("ASSIGN_RULES_PROFILE"),
    profile: rulesProfileSchema,
  }),
  z.strictObject({
    kind: z.literal("IMPORT_COMPETITORS"),
    competitors: z.array(competitorInputSchema),
  }),
  z.strictObject({
    kind: z.literal("UPSERT_COMPETITOR"),
    competitor: competitorSchema,
  }),
  z.strictObject({ kind: z.literal("REMOVE_COMPETITOR"), competitorId: text }),
  z.strictObject({ kind: z.literal("UPSERT_TEAM"), team: teamSchema }),
  z.strictObject({ kind: z.literal("REMOVE_TEAM"), teamId: text }),
  z.strictObject({
    kind: z.literal("SET_CHOREO_PROJECT"),
    teamId: text,
    project: choreoProjectSchema,
  }),
  z.strictObject({
    kind: z.literal("SET_CELL_ORDER"),
    competitorId: text,
    cellIds: z.array(text),
  }),
  z.strictObject({
    kind: z.literal("SET_DECLARED_CONNECTIONS"),
    competitorId: text,
    afterCellIds: z.array(text),
  }),
  z.strictObject({
    kind: z.literal("SET_RUNNING_ORDER"),
    run: runSchema,
    entityIds: z.array(text),
  }),
  z.strictObject({
    kind: z.literal("SET_COMPETITOR_STATUS"),
    entityId: text,
    status: entityStatusSchema,
    reason: z.string().optional(),
  }),
  ...(["START_RUN", "PAUSE_RUN", "END_RUN"] as const).map((kind) =>
    z.strictObject({ kind: z.literal(kind), run: runSchema }),
  ),
  ...(["START_PASSAGE", "PAUSE_PASSAGE", "END_PASSAGE"] as const).map((kind) =>
    z.strictObject({ kind: z.literal(kind), passageId: text }),
  ),
  ...(["TIMER_START", "TIMER_STOP", "TIMER_RESET"] as const).map((kind) =>
    z.strictObject({ kind: z.literal(kind), timer: timerSchema }),
  ),
  z.strictObject({
    kind: z.literal("TIMER_ADJUST"),
    timer: timerSchema,
    deltaMs: finite,
  }),
  z.strictObject({
    kind: z.literal("SET_RECORDED_TIMES"),
    passageId: text,
    durationMs: finite.nonnegative().optional(),
    performanceMs: finite.nonnegative().optional(),
    oppositionMs: finite.nonnegative().optional(),
  }),
  z.strictObject({
    kind: z.literal("SET_CURRENT_PHRASE"),
    passageId: text,
    phraseIndex: nonNegativeInteger,
  }),
  z.strictObject({
    kind: z.literal("PROPOSE_CARD"),
    entityId: text,
    passageId: text.nullable(),
    card: z.enum(["yellow", "red", "black", "green"]),
    reasonCode: text,
    count: z.number().int().positive().optional(),
    note: z.string().optional(),
  }),
  z.strictObject({
    kind: z.literal("PROPOSE_FIXED_PENALTY"),
    entityId: text,
    passageId: text.nullable(),
    penaltyId: text,
    count: z.number().int().positive().optional(),
    note: z.string().optional(),
  }),
  z.strictObject({
    kind: z.literal("CORRECT_SCORE"),
    judgeSlotId: text,
    passageId: text,
    patch: scorePatchSchema,
    reason: text,
  }),
  z.strictObject({ kind: z.literal("PUBLISH_RESULT"), passageId: text }),
  z.strictObject({ kind: z.literal("FREE_SLOT"), slotId: text }),
  z.strictObject({ kind: z.literal("REGENERATE_ACCESS_CODE") }),
  z.strictObject({
    kind: z.literal("START_DEMO"),
    mode: z.enum(["kata", "choreo"]),
    seed: z.number().int().optional(),
  }),
  z.strictObject({ kind: z.literal("EXIT_DEMO") }),
  z.strictObject({
    kind: z.literal("CLAIM_SLOT"),
    slotId: text,
    displayName: z.string().optional(),
    force: z.boolean().optional(),
  }),
  z.strictObject({
    kind: z.literal("SUBMIT_DEDUCTION"),
    passageId: text,
    cellId: text,
    passIndex: nonNegativeInteger,
    criterionId: text,
  }),
  z.strictObject({ kind: z.literal("UNDO_LAST_DEDUCTION"), passageId: text }),
  z.strictObject({
    kind: z.literal("REMOVE_DEDUCTION"),
    passageId: text,
    deductionId: text,
  }),
  ...(["MARK_PASS_MISSED", "UNMARK_PASS_MISSED"] as const).map((kind) =>
    z.strictObject({
      kind: z.literal(kind),
      passageId: text,
      cellId: text,
      passIndex: nonNegativeInteger,
    }),
  ),
  z.strictObject({
    kind: z.literal("SET_ENGAGEMENT_SCORE"),
    passageId: text,
    cellId: text,
    criterionId: text,
    value: finite,
  }),
  z.strictObject({
    kind: z.literal("SET_CONNECTION_SCORE"),
    passageId: text,
    cellId: text,
    value: z.union([finite, z.literal("not-evaluated")]),
  }),
  z.strictObject({
    kind: z.literal("SET_PHRASE_SCORE"),
    passageId: text,
    phraseIndex: nonNegativeInteger,
    criterionId: text,
    value: finite,
  }),
  z.strictObject({
    kind: z.literal("SET_ARTISTIC_SCORE"),
    passageId: text,
    criterionId: text,
    value: finite,
  }),
  ...(["MARK_PHRASE_MISSED", "UNMARK_PHRASE_MISSED"] as const).map((kind) =>
    z.strictObject({
      kind: z.literal(kind),
      passageId: text,
      phraseIndex: nonNegativeInteger,
    }),
  ),
  z.strictObject({ kind: z.literal("VALIDATE_SCORESHEET"), passageId: text }),
  z.strictObject({
    kind: z.literal("RESOLVE_PROPOSAL"),
    proposalId: text,
    decision: z.enum(["validated", "rejected"]),
  }),
  z.strictObject({
    kind: z.literal("ADD_CUSTOM_CARD"),
    entityId: text,
    passageId: text.nullable(),
    card: z.enum(["yellow", "red", "black"]),
    customLabel: text,
    value: finite.optional(),
    count: z.number().int().positive().optional(),
  }),
  z.strictObject({ kind: z.literal("OPEN_VOTE"), subject: voteSubjectSchema }),
  z.strictObject({
    kind: z.literal("CAST_VOTE"),
    voteId: text,
    choice: z.enum(["for", "against", "abstain"]),
  }),
  z.strictObject({
    kind: z.literal("CLOSE_VOTE"),
    voteId: text,
    cancel: z.boolean().optional(),
  }),
]);

export const clientMessageSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("HELLO"),
    protocolVersion: z.literal(PROTOCOL_VERSION),
    role: roleSchema,
    token: z.string().optional(),
    accessCode: z.string().optional(),
  }),
  z.strictObject({ type: z.literal("CMD"), cmdId: text, cmd: commandSchema }),
  z.strictObject({ type: z.literal("PONG") }),
  z.strictObject({ type: z.literal("RESYNC") }),
]);

/** Les types réseau sont dérivés des schémas exécutés à la réception. */
export type Command = z.infer<typeof commandSchema>;
export type ClientMessage = z.infer<typeof clientMessageSchema>;
export type TableCommand = Extract<
  Command,
  { kind: DeclaredTableCommand["kind"] }
>;

// Les déclarations lisibles ci-dessus documentent le contrat ; ces affectations
// empêchent qu'elles décrivent une valeur refusée par les schémas exécutables.
const _schemaAcceptsDeclaredCommand: Command =
  null as unknown as DeclaredCommand;
const _schemaAcceptsDeclaredMessage: ClientMessage =
  null as unknown as DeclaredClientMessage;
void _schemaAcceptsDeclaredCommand;
void _schemaAcceptsDeclaredMessage;
