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

export type TableCommand =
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

export type Command =
  | TableCommand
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

export type ClientMessage =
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
