import type { Mode, RulesProfile } from "../rules/types.js";

export type RunId = "run1" | "run2";
export type TimerId = "passage" | "performance" | "opposition";
export type SlotId = string;
export type Role = "table" | "judge" | "president" | "public";
export type EntityStatus = "active" | "eliminated" | "forfeit" | "withdrawn";

export interface Competitor {
  id: string;
  lastName: string;
  firstName: string;
  license: string | null;
  club: string | null;
  ligue: string | null;
  birthDate: string | null;
  sex: "M" | "F" | null;
  nation: string | null;
  status: EntityStatus;
}

export type CompetitorInput = Omit<Competitor, "id" | "status">;
export type TeamMemberRole = "competitor" | "extra" | "stageAssistant";

export interface TeamMember {
  id: string;
  lastName: string;
  firstName: string;
  license: string | null;
  role: TeamMemberRole;
  isCaptain: boolean;
}

export interface Team {
  id: string;
  name: string;
  club: string | null;
  members: TeamMember[];
  status: EntityStatus;
}

export interface ChoreoPhrase {
  index: number;
  label: string | null;
  classification: "simple" | "complex" | "advanced";
}

export interface ChoreoProject {
  title: string | null;
  phrases: ChoreoPhrase[];
  announcedPerformanceMs: number | null;
  announcedOppositionMs: number | null;
  notes: string | null;
}

export interface Passage {
  id: string;
  run: RunId;
  entityId: string;
  order: number;
  status: "pending" | "running" | "paused" | "done";
  startedAtMs: number | null;
  endedAtMs: number | null;
  recordedTimes: {
    durationMs: number | null;
    performanceMs: number | null;
    oppositionMs: number | null;
  };
  timePenaltySuggestion: Array<{
    reasonCode: string;
    card: "red" | null;
    count: number;
    detail: string;
  }>;
}

export interface TimerState {
  status: "idle" | "running" | "paused";
  startedAtServerMs: number | null;
  accumulatedMs: number;
  lastStoppedAtServerMs: number | null;
}

export interface Deduction {
  id: string;
  cellId: string;
  passIndex: number;
  criterionId: string;
  value: number;
  atMs: number;
}

export interface Scoresheet {
  judgeSlotId: SlotId;
  passageId: string;
  status: "draft" | "validated";
  validatedAtMs: number | null;
  deductions: Deduction[];
  missedPasses: Array<{ cellId: string; passIndex: number }>;
  engagement: Array<{ cellId: string; criterionId: string; value: number }>;
  connections: Array<{ cellId: string; value: number | "not-evaluated" }>;
  phraseScores: Array<{
    phraseIndex: number;
    criterionId: string;
    value: number;
  }>;
  missedPhrases: number[];
  artistic: Array<{ criterionId: string; value: number }>;
}

export interface PenaltyEntry {
  id: string;
  kind: "card" | "fixed-penalty";
  card: "yellow" | "red" | "black" | "green" | null;
  penaltyId: string | null;
  entityId: string;
  passageId: string | null;
  reasonCode: string | null;
  customLabel: string | null;
  customValue: number | null;
  count: number;
  status: "proposed" | "awaiting-president" | "validated" | "rejected";
  origin: "table" | "president" | "vote";
  proposedAtMs: number;
  resolvedAtMs: number | null;
  note: string | null;
}

export type VoteSubject =
  | { kind: "greenCard"; passageId: string }
  | { kind: "penalty"; proposalId: string };

export interface Vote {
  id: string;
  subject: VoteSubject;
  openedBy: "table" | "president";
  openedAtMs: number;
  electorate: SlotId[];
  ballots: Partial<Record<SlotId, "for" | "against" | "abstain">>;
  status: "open" | "closed";
  closedReason: "president" | "all-voted" | "cancelled" | null;
  result: "accepted" | "rejected" | null;
  closedAtMs: number | null;
}

export type ScorePatch =
  | {
      op: "ADD_DEDUCTION";
      cellId: string;
      passIndex: number;
      criterionId: string;
    }
  | { op: "REMOVE_DEDUCTION"; deductionId: string }
  | {
      op: "SET_PASS_MISSED";
      cellId: string;
      passIndex: number;
      missed: boolean;
    }
  | { op: "SET_ENGAGEMENT"; cellId: string; criterionId: string; value: number }
  | { op: "SET_CONNECTION"; cellId: string; value: number | "not-evaluated" }
  | {
      op: "SET_PHRASE_SCORE";
      phraseIndex: number;
      criterionId: string;
      value: number;
    }
  | { op: "SET_PHRASE_MISSED"; phraseIndex: number; missed: boolean }
  | { op: "SET_ARTISTIC"; criterionId: string; value: number };

export interface CorrectionRecord {
  id: string;
  atMs: number;
  judgeSlotId: SlotId;
  passageId: string;
  patch: ScorePatch;
  reason: string;
}

export interface SlotState {
  slotId: SlotId;
  claimed: boolean;
  displayName: string | null;
  connected: boolean;
  lastSeenMs: number | null;
}

export interface CompetitionState {
  schemaVersion: 1;
  revision: number;
  competitionId: string;
  info: {
    name: string;
    mode: Mode;
    category: string;
    date: string;
    level: "regional" | "national";
    judgesCount: number;
    presidentScores: boolean;
    status: "setup" | "running" | "finished";
    demo: boolean;
    exportMeta?: {
      qualificative?: boolean;
      lieu?: string;
      ligueOrganisatrice?: string;
      idExtranetFfe?: string;
      dtReferentAsl?: string;
      sexe?: "mixte" | "H" | "F";
      titreLong?: string;
      xmlWeaponCode?: string;
      fffStatusCodes?: { ranked: string; unranked: string };
      xmlStatusCodes?: {
        ranked: string;
        unranked: string;
        withdrawn: string;
        forfeit: string;
        eliminated: string;
      };
      fffOmitEliminated?: boolean;
    };
  };
  rulesProfile: RulesProfile | null;
  competitors: Competitor[];
  teams: Team[];
  cellOrders: Record<string, string[]>;
  declaredConnections: Record<string, string[]>;
  choreoProjects: Record<string, ChoreoProject>;
  runs: Record<RunId, { status: "pending" | "running" | "paused" | "done" }>;
  passages: Passage[];
  conduct: {
    currentRun: RunId | null;
    currentPassageId: string | null;
    currentPhraseIndex: number | null;
    timers: Record<TimerId, TimerState>;
  };
  scoresheets: Scoresheet[];
  penalties: PenaltyEntry[];
  votes: Vote[];
  corrections: CorrectionRecord[];
  slots: SlotState[];
  publicDisplay: { publishedPassageIds: string[] };
}
