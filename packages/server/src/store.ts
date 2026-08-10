import {
  CHOREO_2025_2026_PROFILE,
  KATA_2025_2026_PROFILE,
  rulesProfileSchema,
  type Command,
  type CompetitionState,
  type CriterionDef,
  type ErrorCode,
  type Mode,
  type Passage,
  type PenaltyEntry,
  type Role,
  type RulesProfile,
  type ScorePatch,
  type Scoresheet,
  type SlotId,
  type TimerState,
} from "@kcsl/shared";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import {
  appendFile,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";

export class CommandError extends Error {
  public constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

interface StoredProfile {
  profile: RulesProfile;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function emptyTimer(): TimerState {
  return {
    status: "idle",
    startedAtServerMs: null,
    accumulatedMs: 0,
    lastStoppedAtServerMs: null,
  };
}

function createSlots(count: number): CompetitionState["slots"] {
  return [
    ...Array.from({ length: count }, (_, index) => ({
      slotId: `judge-${index + 1}`,
      claimed: false,
      displayName: null,
      connected: false,
      lastSeenMs: null,
    })),
    {
      slotId: "president",
      claimed: false,
      displayName: null,
      connected: false,
      lastSeenMs: null,
    },
  ];
}

function newScoresheet(judgeSlotId: SlotId, passageId: string): Scoresheet {
  return {
    judgeSlotId,
    passageId,
    status: "draft",
    validatedAtMs: null,
    deductions: [],
    missedPasses: [],
    engagement: [],
    connections: [],
    phraseScores: [],
    missedPhrases: [],
    artistic: [],
  };
}

function seededShuffle<T>(values: readonly T[], seed: number): T[] {
  let state = seed >>> 0;
  const random = (): number => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [result[index], result[target]] = [result[target]!, result[index]!];
  }
  return result;
}

const TABLE_COMMANDS = new Set<Command["kind"]>([
  "CREATE_COMPETITION",
  "LOAD_COMPETITION",
  "UPDATE_COMPETITION",
  "ASSIGN_RULES_PROFILE",
  "IMPORT_COMPETITORS",
  "UPSERT_COMPETITOR",
  "REMOVE_COMPETITOR",
  "UPSERT_TEAM",
  "REMOVE_TEAM",
  "SET_CHOREO_PROJECT",
  "SET_CELL_ORDER",
  "SET_DECLARED_CONNECTIONS",
  "SET_RUNNING_ORDER",
  "SET_COMPETITOR_STATUS",
  "START_RUN",
  "PAUSE_RUN",
  "END_RUN",
  "START_PASSAGE",
  "PAUSE_PASSAGE",
  "END_PASSAGE",
  "TIMER_START",
  "TIMER_STOP",
  "TIMER_RESET",
  "TIMER_ADJUST",
  "SET_RECORDED_TIMES",
  "SET_CURRENT_PHRASE",
  "PROPOSE_CARD",
  "PROPOSE_FIXED_PENALTY",
  "CORRECT_SCORE",
  "PUBLISH_RESULT",
  "FREE_SLOT",
  "REGENERATE_ACCESS_CODE",
  "START_DEMO",
  "EXIT_DEMO",
  "OPEN_VOTE",
]);
const JUDGE_SCORING_COMMANDS = new Set<Command["kind"]>([
  "SUBMIT_DEDUCTION",
  "UNDO_LAST_DEDUCTION",
  "REMOVE_DEDUCTION",
  "MARK_PASS_MISSED",
  "UNMARK_PASS_MISSED",
  "SET_ENGAGEMENT_SCORE",
  "SET_CONNECTION_SCORE",
  "SET_PHRASE_SCORE",
  "SET_ARTISTIC_SCORE",
  "MARK_PHRASE_MISSED",
  "UNMARK_PHRASE_MISSED",
  "VALIDATE_SCORESHEET",
]);
const PRESIDENT_COMMANDS = new Set<Command["kind"]>([
  "CLAIM_SLOT",
  "RESOLVE_PROPOSAL",
  "ADD_CUSTOM_CARD",
  "OPEN_VOTE",
  "CAST_VOTE",
  "CLOSE_VOTE",
]);

export function commandAllowedForRole(
  role: Role,
  commandKind: Command["kind"],
  presidentScores = false,
): boolean {
  const judgeAllowed =
    commandKind === "CLAIM_SLOT" ||
    commandKind === "CAST_VOTE" ||
    JUDGE_SCORING_COMMANDS.has(commandKind);
  return (
    (role === "table" && TABLE_COMMANDS.has(commandKind)) ||
    (role === "judge" && judgeAllowed) ||
    (role === "president" &&
      (PRESIDENT_COMMANDS.has(commandKind) ||
        (presidentScores && JUDGE_SCORING_COMMANDS.has(commandKind))))
  );
}

export class ApplicationStore {
  public static readonly MAX_PROCESSED_COMMAND_IDS = 2_000;
  public state: CompetitionState | null = null;
  public readonly profiles = new Map<string, StoredProfile>();
  public readonly tokens = new Map<
    string,
    { role: Role; slotId: SlotId | null }
  >();
  public readonly processedCommandIds = new Set<string>();
  public accessCode = "";
  private previousCompetitionId: string | null = null;
  private applicationQueue: Promise<void> = Promise.resolve();
  private activeCommandKind: Command["kind"] | null = null;
  private persistedCurrentCompetitionId: string | null = null;
  private revision = 0;

  public constructor(public readonly dataDirectory: string) {}

  public async initialize(): Promise<void> {
    await mkdir(this.dataDirectory, { recursive: true });
    await Promise.all(
      (await readdir(this.dataDirectory))
        .filter((name) => /\.[0-9a-f-]{36}\.tmp$/iu.test(name))
        .map((name) =>
          rm(join(this.dataDirectory, name), { force: true }).catch(
            () => undefined,
          ),
        ),
    );
    this.profiles.set(KATA_2025_2026_PROFILE.id, {
      profile: clone(KATA_2025_2026_PROFILE),
    });
    this.profiles.set(CHOREO_2025_2026_PROFILE.id, {
      profile: clone(CHOREO_2025_2026_PROFILE),
    });
    await this.loadProfiles();
    await this.loadSession();
    await this.loadLatestCompetition();
  }

  public async createToken(role: Role): Promise<string> {
    const token = randomBytes(16).toString("hex");
    this.tokens.set(token, { role, slotId: null });
    await this.persistSession();
    return token;
  }

  public async bindToken(
    token: string,
    binding: { role: Role; slotId: SlotId | null },
  ): Promise<void> {
    this.tokens.set(token, binding);
    await this.persistSession();
  }

  public async deleteTokens(tokens: string[]): Promise<void> {
    for (const token of tokens) this.tokens.delete(token);
    await this.persistSession();
  }

  public apply(
    command: Command,
    context: { cmdId: string; role: Role; slotId: SlotId | null },
  ): Promise<CompetitionState | null> {
    const operation = this.applicationQueue.then(async () => {
      this.activeCommandKind = command.kind;
      try {
        return await this.applyNow(command, context);
      } finally {
        this.activeCommandKind = null;
      }
    });
    this.applicationQueue = operation.then(
      () => undefined,
      () => undefined,
    );
    return operation;
  }

  public updatePresence(
    slotId: SlotId,
    connected: boolean,
    atMs = Date.now(),
  ): Promise<CompetitionState | null> {
    const operation = this.applicationQueue.then(async () => {
      if (!this.state) return null;
      const slot = this.state.slots.find(
        (candidate) => candidate.slotId === slotId,
      );
      if (!slot) return this.state;
      slot.connected = connected;
      slot.lastSeenMs = atMs;
      this.revision += 1;
      this.state.revision = this.revision;
      await this.persistCompetition();
      return this.state;
    });
    this.applicationQueue = operation.then(
      () => undefined,
      () => undefined,
    );
    return operation;
  }

  public touchPresence(slotId: SlotId, atMs = Date.now()): void {
    const slot = this.state?.slots.find(
      (candidate) => candidate.slotId === slotId,
    );
    if (slot) slot.lastSeenMs = atMs;
  }

  private rememberCommandId(cmdId: string): void {
    if (this.processedCommandIds.has(cmdId)) return;
    this.processedCommandIds.add(cmdId);
    while (
      this.processedCommandIds.size > ApplicationStore.MAX_PROCESSED_COMMAND_IDS
    ) {
      const oldest = this.processedCommandIds.values().next().value as
        string | undefined;
      if (oldest === undefined) break;
      this.processedCommandIds.delete(oldest);
    }
  }

  private async applyNow(
    command: Command,
    context: { cmdId: string; role: Role; slotId: SlotId | null },
  ): Promise<CompetitionState | null> {
    const allowed = commandAllowedForRole(
      context.role,
      command.kind,
      this.state?.info.presidentScores === true,
    );
    if (!allowed) {
      throw new CommandError(
        "ROLE_FORBIDDEN",
        context.role === "public"
          ? "L’écran public est en lecture seule."
          : "Cette action n’est pas autorisée pour ce rôle.",
      );
    }

    if (command.kind === "REGENERATE_ACCESS_CODE") {
      this.accessCode = this.generateAccessCode();
      if (this.state) await this.appendEvent(context, command);
      this.rememberCommandId(context.cmdId);
      await this.persistSession();
      await this.rotateJournal();
      return this.state;
    }

    if (command.kind === "EXIT_DEMO") {
      const demo = this.requireState();
      if (!demo.info.demo)
        throw new CommandError(
          "BAD_STATE",
          "La compétition active n’est pas une démo.",
        );
      this.revision += 1;
      demo.revision = this.revision;
      await this.appendEvent(context, command);
      await this.persistCompetition();
      const activeSlots = clone(demo.slots);
      const previous = this.previousCompetitionId;
      this.previousCompetitionId = null;
      await this.persistSession();
      if (previous) {
        await this.loadCompetition(previous);
        this.state!.slots = createSlots(this.state!.info.judgesCount).map(
          (slot) =>
            activeSlots.find(({ slotId }) => slotId === slot.slotId) ?? slot,
        );
        this.revision += 1;
        this.state!.revision = this.revision;
        await this.persistCompetition();
      } else {
        this.state = null;
        await rm(join(this.dataDirectory, "current.json"), { force: true });
      }
      this.rememberCommandId(context.cmdId);
      await this.persistSession();
      await this.rotateJournal();
      return this.state;
    }

    if (command.kind === "CREATE_COMPETITION") {
      if (command.judgesCount < 1 || command.judgesCount > 12) {
        throw new CommandError(
          "OUT_OF_RANGE",
          "Le nombre de juges doit être compris entre 1 et 12.",
        );
      }
      this.state = {
        schemaVersion: 1,
        revision: 0,
        competitionId: randomUUID(),
        info: {
          name: command.name,
          mode: command.mode,
          category: command.category,
          date: command.date,
          level: command.level,
          judgesCount: command.judgesCount,
          presidentScores: command.presidentScores ?? false,
          status: "setup",
          demo: false,
        },
        rulesProfile: null,
        competitors: [],
        teams: [],
        cellOrders: {},
        declaredConnections: {},
        choreoProjects: {},
        runs: { run1: { status: "pending" }, run2: { status: "pending" } },
        passages: [],
        conduct: {
          currentRun: null,
          currentPassageId: null,
          currentPhraseIndex: null,
          timers: {
            passage: emptyTimer(),
            performance: emptyTimer(),
            opposition: emptyTimer(),
          },
        },
        scoresheets: [],
        penalties: [],
        votes: [],
        corrections: [],
        slots: createSlots(command.judgesCount),
        publicDisplay: { publishedPassageIds: [] },
      };
    } else if (command.kind === "LOAD_COMPETITION") {
      await this.loadCompetition(command.competitionId);
    } else if (command.kind === "START_DEMO") {
      await this.startDemo(command.mode, command.seed ?? 42);
    } else {
      const state = this.requireState();
      this.applyToState(state, command, context);
    }

    const state = this.requireState();
    if (command.kind === "FREE_SLOT") {
      for (const [token, binding] of this.tokens) {
        if (binding.slotId === command.slotId) this.tokens.delete(token);
      }
      await this.persistSession();
    }
    this.revision += 1;
    state.revision = this.revision;
    await this.appendEvent(context, command);
    await this.persistCompetition();
    this.rememberCommandId(context.cmdId);
    await this.rotateJournal();
    return state;
  }

  private applyToState(
    state: CompetitionState,
    command: Exclude<
      Command,
      { kind: "CREATE_COMPETITION" | "LOAD_COMPETITION" }
    >,
    context: { role: Role; slotId: SlotId | null },
  ): void {
    switch (command.kind) {
      case "UPDATE_COMPETITION": {
        const count = command.judgesCount ?? state.info.judgesCount;
        if (
          command.judgesCount !== undefined &&
          command.judgesCount !== state.info.judgesCount &&
          state.votes.some(({ status }) => status === "open")
        )
          throw new CommandError(
            "BAD_STATE",
            "Impossible de modifier le jury pendant un vote.",
          );
        if (count < 1 || count > 12) {
          throw new CommandError(
            "OUT_OF_RANGE",
            "Le nombre de juges doit être compris entre 1 et 12.",
          );
        }
        Object.assign(state.info, command);
        state.slots = createSlots(count).map(
          (slot) =>
            state.slots.find(({ slotId }) => slotId === slot.slotId) ?? slot,
        );
        return;
      }
      case "PUBLISH_RESULT": {
        const passage = this.passage(state, command.passageId);
        if (state.publicDisplay.publishedPassageIds.includes(passage.id))
          throw new CommandError("BAD_STATE", "Ce résultat est déjà publié.");
        const validated = Array.from(
          { length: state.info.judgesCount },
          (_, index) => `judge-${index + 1}`,
        ).every((slotId) =>
          state.scoresheets.some(
            (sheet) =>
              sheet.judgeSlotId === slotId &&
              sheet.passageId === passage.id &&
              sheet.status === "validated",
          ),
        );
        if (!validated)
          throw new CommandError(
            "BAD_STATE",
            "Toutes les feuilles doivent être validées avant publication.",
          );
        state.publicDisplay.publishedPassageIds.push(passage.id);
        return;
      }
      case "START_DEMO":
      case "EXIT_DEMO":
        return;
      case "ASSIGN_RULES_PROFILE":
        if (command.profile.mode !== state.info.mode) {
          throw new CommandError(
            "WRONG_MODE",
            "Ce règlement ne correspond pas au mode de la compétition.",
          );
        }
        if (
          !command.profile.categories.some(
            ({ id }) => id === state.info.category,
          )
        ) {
          throw new CommandError(
            "BAD_STATE",
            "Ce règlement ne contient pas la catégorie de la compétition.",
          );
        }
        state.rulesProfile = clone(command.profile);
        return;
      case "IMPORT_COMPETITORS":
        this.assertMode(state, "kata");
        for (const competitor of command.competitors) {
          state.competitors.push({
            ...competitor,
            id: randomUUID(),
            status: "active",
          });
        }
        return;
      case "UPSERT_COMPETITOR": {
        this.assertMode(state, "kata");
        const found = state.competitors.findIndex(
          ({ id }) => id === command.competitor.id,
        );
        if (found === -1)
          state.competitors.push({ ...command.competitor, status: "active" });
        else
          state.competitors[found] = {
            ...command.competitor,
            status: state.competitors[found]!.status,
          };
        return;
      }
      case "REMOVE_COMPETITOR": {
        this.assertMode(state, "kata");
        const index = state.competitors.findIndex(
          ({ id }) => id === command.competitorId,
        );
        if (index === -1)
          throw new CommandError(
            "UNKNOWN_TARGET",
            "Ce pratiquant est introuvable.",
          );
        if (
          state.passages.some(
            ({ entityId, status }) =>
              entityId === command.competitorId && status !== "pending",
          )
        ) {
          throw new CommandError(
            "BAD_STATE",
            "Ce pratiquant a déjà un passage — utilisez le statut Forfait ou Abandon.",
          );
        }
        state.competitors.splice(index, 1);
        state.passages = state.passages.filter(
          ({ entityId }) => entityId !== command.competitorId,
        );
        delete state.cellOrders[command.competitorId];
        delete state.declaredConnections[command.competitorId];
        return;
      }
      case "UPSERT_TEAM": {
        this.assertMode(state, "choreo");
        if (
          command.team.members.filter(
            ({ isCaptain, role }) => isCaptain && role === "competitor",
          ).length !== 1 ||
          command.team.members.some(
            ({ isCaptain, role }) => isCaptain && role !== "competitor",
          )
        ) {
          throw new CommandError(
            "BAD_STATE",
            "Une équipe doit avoir exactement un capitaine.",
          );
        }
        const category = state.rulesProfile?.categories.find(
          ({ id }) => id === state.info.category,
        );
        const competitors = command.team.members.filter(
          ({ role }) => role === "competitor",
        );
        if (
          category?.entity.kind === "team" &&
          (competitors.length < category.entity.minCompetitors ||
            competitors.length > category.entity.maxCompetitors)
        ) {
          throw new CommandError(
            "OUT_OF_RANGE",
            `Cette catégorie exige entre ${category.entity.minCompetitors} et ${category.entity.maxCompetitors} combattants.`,
          );
        }
        const index = state.teams.findIndex(({ id }) => id === command.team.id);
        if (index === -1) state.teams.push(command.team);
        else
          state.teams[index] = {
            ...command.team,
            status: state.teams[index]!.status,
          };
        return;
      }
      case "REMOVE_TEAM":
        this.assertMode(state, "choreo");
        state.teams = state.teams.filter(({ id }) => id !== command.teamId);
        state.passages = state.passages.filter(
          ({ entityId }) => entityId !== command.teamId,
        );
        delete state.choreoProjects[command.teamId];
        return;
      case "SET_CHOREO_PROJECT":
        this.assertMode(state, "choreo");
        if (!state.teams.some(({ id }) => id === command.teamId))
          throw new CommandError(
            "UNKNOWN_TARGET",
            "Cette équipe est introuvable.",
          );
        if (
          state.passages.some(
            ({ entityId, status }) =>
              entityId === command.teamId && status !== "pending",
          )
        )
          throw new CommandError(
            "BAD_STATE",
            "Le projet chorégraphique ne peut plus être modifié après le début du passage.",
          );
        if (
          command.project.phrases.some(
            (phrase, index) =>
              phrase.index !== index ||
              (state.rulesProfile?.units.kind === "declaredPhrases" &&
                !state.rulesProfile.units.classes.some(
                  ({ id }) => id === phrase.classification,
                )),
          )
        )
          throw new CommandError(
            "OUT_OF_RANGE",
            "Les phrases doivent être numérotées dans l’ordre à partir de 1.",
          );
        state.choreoProjects[command.teamId] = command.project;
        return;
      case "SET_CELL_ORDER":
        this.assertMode(state, "kata");
        state.cellOrders[command.competitorId] = [...command.cellIds];
        return;
      case "SET_DECLARED_CONNECTIONS":
        this.assertMode(state, "kata");
        state.declaredConnections[command.competitorId] = [
          ...command.afterCellIds,
        ];
        return;
      case "SET_RUNNING_ORDER": {
        if (state.info.mode === "choreo" && command.run === "run2") {
          throw new CommandError(
            "WRONG_MODE",
            "La chorégraphie ne comporte qu’un passage.",
          );
        }
        state.passages = state.passages.filter(
          ({ run }) => run !== command.run,
        );
        state.passages.push(
          ...command.entityIds.map((entityId, order) => ({
            id: `p-${command.run}-${entityId}`,
            run: command.run,
            entityId,
            order,
            status: "pending" as const,
            startedAtMs: null,
            endedAtMs: null,
            recordedTimes: {
              durationMs: null,
              performanceMs: null,
              oppositionMs: null,
            },
            timePenaltySuggestion: [],
          })),
        );
        return;
      }
      case "SET_COMPETITOR_STATUS": {
        const entity =
          state.info.mode === "kata"
            ? state.competitors.find(({ id }) => id === command.entityId)
            : state.teams.find(({ id }) => id === command.entityId);
        if (!entity)
          throw new CommandError(
            "UNKNOWN_TARGET",
            "Ce participant est introuvable.",
          );
        entity.status = command.status;
        return;
      }
      case "START_RUN":
        if (state.info.mode === "choreo" && command.run === "run2")
          throw new CommandError(
            "WRONG_MODE",
            "La chorégraphie ne comporte qu’un passage.",
          );
        state.runs[command.run].status = "running";
        state.conduct.currentRun = command.run;
        state.info.status = "running";
        return;
      case "PAUSE_RUN":
        if (state.info.mode === "choreo" && command.run === "run2")
          throw new CommandError(
            "WRONG_MODE",
            "La chorégraphie ne comporte qu’un passage.",
          );
        state.runs[command.run].status = "paused";
        return;
      case "END_RUN":
        if (state.info.mode === "choreo" && command.run === "run2")
          throw new CommandError(
            "WRONG_MODE",
            "La chorégraphie ne comporte qu’un passage.",
          );
        state.runs[command.run].status = "done";
        return;
      case "START_PASSAGE": {
        const passage = this.passage(state, command.passageId);
        if (state.passages.some(({ status }) => status === "running")) {
          throw new CommandError(
            "BAD_STATE",
            "Un autre passage est déjà en cours.",
          );
        }
        passage.status = "running";
        passage.startedAtMs ??= Date.now();
        state.conduct.currentPassageId = passage.id;
        state.conduct.currentRun = passage.run;
        if (state.info.mode === "choreo") {
          const phrases = state.choreoProjects[passage.entityId]?.phrases ?? [];
          if (phrases.length === 0)
            throw new CommandError(
              "BAD_STATE",
              "Le projet chorégraphique doit contenir au moins une phrase.",
            );
          state.conduct.currentPhraseIndex ??= 0;
        }
        return;
      }
      case "PAUSE_PASSAGE": {
        const passage = this.passage(state, command.passageId);
        if (passage.status !== "running")
          throw new CommandError(
            "BAD_STATE",
            "Seul un passage en cours peut être mis en pause.",
          );
        passage.status = "paused";
        if (state.info.mode === "kata")
          this.stopTimer(state.conduct.timers.passage);
        else {
          this.stopTimer(state.conduct.timers.performance);
          if (state.conduct.timers.opposition.status === "running") {
            this.stopTimer(state.conduct.timers.opposition);
            state.conduct.timers.opposition.lastStoppedAtServerMs = Date.now();
          }
        }
        return;
      }
      case "END_PASSAGE": {
        const passage = this.passage(state, command.passageId);
        if (passage.status !== "running" && passage.status !== "paused")
          throw new CommandError(
            "BAD_STATE",
            "Ce passage ne peut pas être terminé dans son état actuel.",
          );
        passage.status = "done";
        passage.endedAtMs = Date.now();
        if (state.info.mode === "kata") {
          this.stopTimer(state.conduct.timers.passage);
          passage.recordedTimes.durationMs ??= this.elapsed(
            state.conduct.timers.passage,
          );
        } else {
          this.finishOppositionGrace(state);
          this.stopTimer(state.conduct.timers.performance);
          this.stopTimer(state.conduct.timers.opposition);
          passage.recordedTimes.performanceMs ??= this.elapsed(
            state.conduct.timers.performance,
          );
          passage.recordedTimes.oppositionMs ??= this.elapsed(
            state.conduct.timers.opposition,
          );
          this.updateTimePenaltySuggestions(state, passage);
        }
        state.conduct.currentPassageId = null;
        state.conduct.currentPhraseIndex = null;
        return;
      }
      case "TIMER_START": {
        this.assertTimerMode(state, command.timer);
        this.assertPassageRunning(state);
        const timer = state.conduct.timers[command.timer];
        if (timer.status === "running")
          throw new CommandError("BAD_STATE", "Ce chronomètre est déjà lancé.");
        if (command.timer === "opposition") this.finishOppositionGrace(state);
        timer.status = "running";
        timer.startedAtServerMs = Date.now();
        return;
      }
      case "TIMER_STOP": {
        this.assertTimerMode(state, command.timer);
        this.assertPassageRunning(state);
        const timer = state.conduct.timers[command.timer];
        if (timer.status !== "running")
          throw new CommandError(
            "BAD_STATE",
            "Ce chronomètre n’est pas lancé.",
          );
        this.stopTimer(timer);
        timer.lastStoppedAtServerMs =
          command.timer === "opposition" ? Date.now() : null;
        return;
      }
      case "TIMER_ADJUST": {
        this.assertTimerMode(state, command.timer);
        this.assertPassageRunning(state);
        const timer = state.conduct.timers[command.timer];
        if (timer.status === "idle")
          throw new CommandError(
            "BAD_STATE",
            "Lancez le chronomètre avant de l’ajuster.",
          );
        timer.accumulatedMs = Math.max(
          0,
          timer.accumulatedMs + command.deltaMs,
        );
        return;
      }
      case "TIMER_RESET":
        this.assertTimerMode(state, command.timer);
        this.assertPassageRunning(state);
        state.conduct.timers[command.timer] = emptyTimer();
        return;
      case "SET_RECORDED_TIMES": {
        const passage = this.passage(state, command.passageId);
        if (state.info.mode === "kata") {
          if (
            command.performanceMs !== undefined ||
            command.oppositionMs !== undefined
          )
            throw new CommandError(
              "WRONG_MODE",
              "Les temps de performance et d’opposition sont réservés à la chorégraphie.",
            );
        } else if (command.durationMs !== undefined) {
          throw new CommandError(
            "WRONG_MODE",
            "Le temps de passage simple est réservé au kata.",
          );
        }
        const values = [
          command.durationMs,
          command.performanceMs,
          command.oppositionMs,
        ].filter((value): value is number => value !== undefined);
        if (values.some((value) => !Number.isInteger(value) || value < 0))
          throw new CommandError(
            "OUT_OF_RANGE",
            "Les temps enregistrés doivent être positifs.",
          );
        const performanceMs =
          command.performanceMs ?? passage.recordedTimes.performanceMs;
        const oppositionMs =
          command.oppositionMs ?? passage.recordedTimes.oppositionMs;
        if (
          performanceMs !== null &&
          oppositionMs !== null &&
          oppositionMs > performanceMs
        )
          throw new CommandError(
            "OUT_OF_RANGE",
            "Le temps d’opposition ne peut pas dépasser la performance.",
          );
        if (command.durationMs !== undefined)
          passage.recordedTimes.durationMs = command.durationMs;
        if (command.performanceMs !== undefined)
          passage.recordedTimes.performanceMs = command.performanceMs;
        if (command.oppositionMs !== undefined)
          passage.recordedTimes.oppositionMs = command.oppositionMs;
        this.updateTimePenaltySuggestions(state, passage);
        return;
      }
      case "SET_CURRENT_PHRASE": {
        this.assertMode(state, "choreo");
        const passage = this.passage(state, command.passageId);
        if (
          state.conduct.currentPassageId !== passage.id ||
          passage.status !== "running"
        )
          throw new CommandError(
            "BAD_STATE",
            "La phrase courante ne peut être pilotée que pendant la performance.",
          );
        const phrases = state.choreoProjects[passage.entityId]?.phrases ?? [];
        if (
          command.phraseIndex < 0 ||
          command.phraseIndex >= phrases.length ||
          !Number.isInteger(command.phraseIndex)
        )
          throw new CommandError("OUT_OF_RANGE", "Cette phrase n’existe pas.");
        state.conduct.currentPhraseIndex = command.phraseIndex;
        return;
      }
      case "PROPOSE_CARD":
        {
          const entity =
            state.info.mode === "kata"
              ? state.competitors.find(({ id }) => id === command.entityId)
              : state.teams.find(({ id }) => id === command.entityId);
          const definition = state.rulesProfile?.cards.find(
            ({ id, color, enabled }) =>
              id === command.reasonCode && color === command.card && enabled,
          );
          if (!entity || !definition || command.card === "green")
            throw new CommandError(
              "UNKNOWN_TARGET",
              "Ce carton ou ce participant est introuvable.",
            );
          if (
            command.passageId !== null &&
            this.passage(state, command.passageId).entityId !== command.entityId
          )
            throw new CommandError(
              "BAD_STATE",
              "Ce passage ne correspond pas au participant.",
            );
          if (!Number.isInteger(command.count ?? 1) || (command.count ?? 1) < 1)
            throw new CommandError(
              "OUT_OF_RANGE",
              "Le nombre de cartons doit être positif.",
            );
          if (
            definition.effect.kind === "formula" &&
            state.penalties.some(
              (entry) =>
                entry.entityId === command.entityId &&
                entry.passageId === command.passageId &&
                entry.reasonCode === command.reasonCode &&
                entry.status !== "rejected",
            )
          )
            throw new CommandError(
              "BAD_STATE",
              "Cette pénalité chronométrique a déjà été proposée.",
            );
        }
        state.penalties.push({
          id: randomUUID(),
          kind: "card",
          card: command.card,
          penaltyId: null,
          entityId: command.entityId,
          passageId: command.passageId,
          reasonCode: command.reasonCode,
          customLabel: null,
          customValue: null,
          count: command.count ?? 1,
          status: "proposed",
          origin: "table",
          proposedAtMs: Date.now(),
          resolvedAtMs: null,
          note: command.note ?? null,
        });
        return;
      case "PROPOSE_FIXED_PENALTY":
        state.penalties.push({
          id: randomUUID(),
          kind: "fixed-penalty",
          card: null,
          penaltyId: command.penaltyId,
          entityId: command.entityId,
          passageId: command.passageId,
          reasonCode: null,
          customLabel: null,
          customValue: null,
          count: command.count ?? 1,
          status: "proposed",
          origin: "table",
          proposedAtMs: Date.now(),
          resolvedAtMs: null,
          note: command.note ?? null,
        });
        return;
      case "CORRECT_SCORE": {
        if (!command.reason.trim())
          throw new CommandError(
            "BAD_STATE",
            "Un motif de correction est obligatoire.",
          );
        const sheet = state.scoresheets.find(
          ({ judgeSlotId, passageId }) =>
            judgeSlotId === command.judgeSlotId &&
            passageId === command.passageId,
        );
        if (!sheet)
          throw new CommandError(
            "UNKNOWN_TARGET",
            "Cette feuille de notation est introuvable.",
          );
        this.applyScorePatch(sheet, command.patch, state);
        state.corrections.push({
          id: randomUUID(),
          atMs: Date.now(),
          judgeSlotId: command.judgeSlotId,
          passageId: command.passageId,
          patch: command.patch,
          reason: command.reason,
        });
        return;
      }
      case "CLAIM_SLOT": {
        const slot = state.slots.find(
          ({ slotId }) => slotId === command.slotId,
        );
        if (!slot)
          throw new CommandError("UNKNOWN_TARGET", "Ce slot n’existe pas.");
        if (
          (context.role === "judge" && !command.slotId.startsWith("judge-")) ||
          (context.role === "president" && command.slotId !== "president")
        )
          throw new CommandError(
            "ROLE_FORBIDDEN",
            "Cette place ne correspond pas au rôle de cette tablette.",
          );
        if (slot.claimed && !command.force)
          throw new CommandError("SLOT_TAKEN", "Ce slot est déjà attribué.");
        slot.claimed = true;
        slot.connected = true;
        slot.displayName = command.displayName?.trim() || slot.slotId;
        slot.lastSeenMs = Date.now();
        return;
      }
      case "FREE_SLOT": {
        const slot = state.slots.find(
          ({ slotId }) => slotId === command.slotId,
        );
        if (!slot)
          throw new CommandError("UNKNOWN_TARGET", "Ce slot n’existe pas.");
        if (!slot.claimed)
          throw new CommandError("BAD_STATE", "Ce slot est déjà libre.");
        slot.claimed = false;
        slot.connected = false;
        slot.displayName = null;
        slot.lastSeenMs = null;
        return;
      }
      case "SUBMIT_DEDUCTION": {
        const passage = this.scorePassage(
          state,
          context,
          command.passageId,
          "run1",
        );
        const cell = this.kataCell(state, command.cellId);
        if (command.passIndex < 0 || command.passIndex >= cell.passCount)
          throw new CommandError("OUT_OF_RANGE", "Cette passe n’existe pas.");
        const sheet = this.sheet(state, context.slotId, command.passageId);
        this.ensureDraft(sheet);
        const component = state.rulesProfile?.components.find(
          (candidate) => candidate.kind === "subtractive",
        );
        const definition =
          component?.kind === "subtractive"
            ? component.deductions.find(({ id }) => id === command.criterionId)
            : undefined;
        if (!definition)
          throw new CommandError(
            "UNKNOWN_TARGET",
            "Ce critère de retrait n’existe pas.",
          );
        sheet.deductions.push({
          id: randomUUID(),
          cellId: command.cellId,
          passIndex: command.passIndex,
          criterionId: command.criterionId,
          value: definition.value,
          atMs: Date.now(),
        });
        void passage;
        return;
      }
      case "UNDO_LAST_DEDUCTION": {
        this.scorePassage(state, context, command.passageId, "run1");
        const sheet = this.sheet(state, context.slotId, command.passageId);
        this.ensureDraft(sheet);
        if (sheet.deductions.length === 0)
          throw new CommandError(
            "NOTHING_TO_UNDO",
            "Aucun retrait ne peut être annulé.",
          );
        let latestIndex = 0;
        for (let index = 1; index < sheet.deductions.length; index += 1) {
          if (
            sheet.deductions[index]!.atMs >= sheet.deductions[latestIndex]!.atMs
          )
            latestIndex = index;
        }
        sheet.deductions.splice(latestIndex, 1);
        return;
      }
      case "REMOVE_DEDUCTION": {
        this.scorePassage(state, context, command.passageId, "run1");
        const sheet = this.sheet(state, context.slotId, command.passageId);
        this.ensureDraft(sheet);
        const index = sheet.deductions.findIndex(
          ({ id }) => id === command.deductionId,
        );
        if (index === -1)
          throw new CommandError("UNKNOWN_TARGET", "Ce retrait n’existe pas.");
        sheet.deductions.splice(index, 1);
        return;
      }
      case "MARK_PASS_MISSED":
      case "UNMARK_PASS_MISSED": {
        this.scorePassage(state, context, command.passageId, "run1");
        const cell = this.kataCell(state, command.cellId);
        if (command.passIndex < 0 || command.passIndex >= cell.passCount)
          throw new CommandError("OUT_OF_RANGE", "Cette passe n’existe pas.");
        const sheet = this.sheet(state, context.slotId, command.passageId);
        this.ensureDraft(sheet);
        const alreadyMarked = sheet.missedPasses.some(
          ({ cellId, passIndex }) =>
            cellId === command.cellId && passIndex === command.passIndex,
        );
        if (
          (command.kind === "MARK_PASS_MISSED" && alreadyMarked) ||
          (command.kind === "UNMARK_PASS_MISSED" && !alreadyMarked)
        )
          throw new CommandError(
            "BAD_STATE",
            command.kind === "MARK_PASS_MISSED"
              ? "Cette passe est déjà marquée comme oubliée."
              : "Cette passe n’est pas marquée comme oubliée.",
          );
        sheet.missedPasses = sheet.missedPasses.filter(
          ({ cellId, passIndex }) =>
            cellId !== command.cellId || passIndex !== command.passIndex,
        );
        if (command.kind === "MARK_PASS_MISSED")
          sheet.missedPasses.push({
            cellId: command.cellId,
            passIndex: command.passIndex,
          });
        return;
      }
      case "SET_ENGAGEMENT_SCORE": {
        this.scorePassage(state, context, command.passageId, "run2");
        this.kataCell(state, command.cellId);
        const component = state.rulesProfile?.components.find(
          (candidate) =>
            candidate.kind === "additiveGrid" && candidate.runId === "run2",
        );
        const criterion =
          component?.kind === "additiveGrid"
            ? component.criteria.find(({ id }) => id === command.criterionId)
            : undefined;
        if (!criterion)
          throw new CommandError(
            "UNKNOWN_TARGET",
            "Ce critère d’engagement n’existe pas.",
          );
        const minimum =
          criterion.input.kind === "levels"
            ? Math.min(...criterion.input.levels.map(({ value }) => value))
            : criterion.input.min;
        const validStep =
          criterion.input.kind !== "step" ||
          Math.abs(
            (command.value - minimum) / criterion.input.stepValue -
              Math.round((command.value - minimum) / criterion.input.stepValue),
          ) < 1e-9;
        if (
          command.value < minimum ||
          command.value > criterion.max ||
          !validStep
        )
          throw new CommandError(
            "OUT_OF_RANGE",
            "Cette valeur n’appartient pas à l’échelle.",
          );
        const sheet = this.sheet(state, context.slotId, command.passageId);
        this.ensureDraft(sheet);
        sheet.engagement = sheet.engagement.filter(
          ({ cellId, criterionId }) =>
            cellId !== command.cellId || criterionId !== command.criterionId,
        );
        sheet.engagement.push({
          cellId: command.cellId,
          criterionId: command.criterionId,
          value: command.value,
        });
        return;
      }
      case "SET_CONNECTION_SCORE": {
        const passage = this.scorePassage(
          state,
          context,
          command.passageId,
          "run2",
        );
        this.kataCell(state, command.cellId);
        if (
          !(state.declaredConnections[passage.entityId] ?? []).includes(
            command.cellId,
          )
        )
          throw new CommandError(
            "BAD_STATE",
            "Cette connexion n’a pas été déclarée.",
          );
        const component = state.rulesProfile?.components.find(
          (candidate) =>
            candidate.kind === "additiveGrid" && candidate.runId === "run2",
        );
        const levels =
          component?.kind === "additiveGrid"
            ? component.optionalCriteria.find(({ id }) => id === "connection")
                ?.levels
            : undefined;
        const allowed =
          levels?.map(({ value }) =>
            value === null ? "not-evaluated" : value,
          ) ?? [];
        if (!allowed.includes(command.value))
          throw new CommandError(
            "OUT_OF_RANGE",
            "Cette valeur de connexion est invalide.",
          );
        const sheet = this.sheet(state, context.slotId, command.passageId);
        this.ensureDraft(sheet);
        sheet.connections = sheet.connections.filter(
          ({ cellId }) => cellId !== command.cellId,
        );
        sheet.connections.push({
          cellId: command.cellId,
          value: command.value,
        });
        return;
      }
      case "SET_PHRASE_SCORE": {
        const passage = this.choreoScorePassage(
          state,
          context,
          command.passageId,
        );
        this.assertChoreoPhrase(state, passage.entityId, command.phraseIndex);
        this.assertPhraseAvailable(state, passage.status, command.phraseIndex);
        const component = state.rulesProfile?.components.find(
          (candidate) => candidate.kind === "perUnitGrid",
        );
        const criterion =
          component?.kind === "perUnitGrid"
            ? component.criteria.find(({ id }) => id === command.criterionId)
            : undefined;
        if (!criterion)
          throw new CommandError(
            "UNKNOWN_TARGET",
            "Ce critère technique n’existe pas.",
          );
        this.assertCriterionValue(criterion, command.value);
        const sheet = this.sheet(state, context.slotId, command.passageId);
        this.ensureDraft(sheet);
        sheet.phraseScores = sheet.phraseScores.filter(
          ({ phraseIndex, criterionId }) =>
            phraseIndex !== command.phraseIndex ||
            criterionId !== command.criterionId,
        );
        sheet.phraseScores.push({
          phraseIndex: command.phraseIndex,
          criterionId: command.criterionId,
          value: command.value,
        });
        return;
      }
      case "SET_ARTISTIC_SCORE": {
        this.choreoScorePassage(state, context, command.passageId);
        const component = state.rulesProfile?.components.find(
          (candidate) =>
            candidate.kind === "additiveGrid" &&
            candidate.per === "performance",
        );
        const criterion =
          component?.kind === "additiveGrid"
            ? component.criteria.find(({ id }) => id === command.criterionId)
            : undefined;
        if (!criterion)
          throw new CommandError(
            "UNKNOWN_TARGET",
            "Ce critère artistique n’existe pas.",
          );
        this.assertCriterionValue(criterion, command.value);
        const sheet = this.sheet(state, context.slotId, command.passageId);
        this.ensureDraft(sheet);
        sheet.artistic = sheet.artistic.filter(
          ({ criterionId }) => criterionId !== command.criterionId,
        );
        sheet.artistic.push({
          criterionId: command.criterionId,
          value: command.value,
        });
        return;
      }
      case "MARK_PHRASE_MISSED":
      case "UNMARK_PHRASE_MISSED": {
        const passage = this.choreoScorePassage(
          state,
          context,
          command.passageId,
        );
        this.assertChoreoPhrase(state, passage.entityId, command.phraseIndex);
        this.assertPhraseAvailable(state, passage.status, command.phraseIndex);
        const sheet = this.sheet(state, context.slotId, command.passageId);
        this.ensureDraft(sheet);
        const marked = sheet.missedPhrases.includes(command.phraseIndex);
        if (
          (command.kind === "MARK_PHRASE_MISSED" && marked) ||
          (command.kind === "UNMARK_PHRASE_MISSED" && !marked)
        )
          throw new CommandError(
            "BAD_STATE",
            marked
              ? "Cette phrase est déjà marquée non réalisée."
              : "Cette phrase n’est pas marquée non réalisée.",
          );
        sheet.missedPhrases = sheet.missedPhrases.filter(
          (index) => index !== command.phraseIndex,
        );
        if (command.kind === "MARK_PHRASE_MISSED") {
          sheet.missedPhrases.push(command.phraseIndex);
          sheet.phraseScores = sheet.phraseScores.filter(
            ({ phraseIndex }) => phraseIndex !== command.phraseIndex,
          );
        }
        return;
      }
      case "VALIDATE_SCORESHEET": {
        const passage =
          state.info.mode === "choreo"
            ? this.choreoScorePassage(state, context, command.passageId)
            : this.scorePassage(state, context, command.passageId);
        const sheet = this.sheet(state, context.slotId, command.passageId);
        this.ensureDraft(sheet);
        if (passage.status !== "done")
          throw new CommandError(
            "BAD_STATE",
            "Le passage doit être terminé avant de valider les notes.",
          );
        if (state.info.mode === "choreo") {
          const phrases = state.choreoProjects[passage.entityId]?.phrases ?? [];
          const technical = state.rulesProfile?.components.find(
            (candidate) => candidate.kind === "perUnitGrid",
          );
          const artistic = state.rulesProfile?.components.find(
            (candidate) =>
              candidate.kind === "additiveGrid" &&
              candidate.per === "performance",
          );
          const missing: string[] = [];
          for (const phrase of phrases) {
            if (sheet.missedPhrases.includes(phrase.index)) continue;
            const count =
              technical?.kind === "perUnitGrid"
                ? technical.criteria.filter(
                    (criterion) =>
                      !sheet.phraseScores.some(
                        (entry) =>
                          entry.phraseIndex === phrase.index &&
                          entry.criterionId === criterion.id,
                      ),
                  ).length
                : 0;
            if (count > 0)
              missing.push(
                `${count} critère${count > 1 ? "s" : ""} non renseigné${count > 1 ? "s" : ""} pour la phrase ${phrase.index + 1}`,
              );
          }
          const artisticMissing =
            artistic?.kind === "additiveGrid"
              ? artistic.criteria.filter(
                  (criterion) =>
                    !sheet.artistic.some(
                      (entry) => entry.criterionId === criterion.id,
                    ),
                ).length
              : 0;
          if (artisticMissing > 0)
            missing.push(
              `${artisticMissing} critère${artisticMissing > 1 ? "s" : ""} artistique${artisticMissing > 1 ? "s" : ""} non renseigné${artisticMissing > 1 ? "s" : ""}`,
            );
          if (missing.length > 0)
            throw new CommandError("SHEET_INCOMPLETE", missing.join(" ; "));
        } else if (passage.run === "run2") {
          const component = state.rulesProfile?.components.find(
            (candidate) =>
              candidate.kind === "additiveGrid" && candidate.runId === "run2",
          );
          const cells =
            state.rulesProfile?.units.kind === "fixedCells"
              ? state.rulesProfile.units.cells
              : [];
          const missing: string[] = [];
          if (component?.kind === "additiveGrid") {
            for (const cell of cells) {
              const count = component.criteria.filter(
                (criterion) =>
                  !sheet.engagement.some(
                    (entry) =>
                      entry.cellId === cell.id &&
                      entry.criterionId === criterion.id,
                  ),
              ).length;
              if (count > 0)
                missing.push(
                  `${count} critère${count > 1 ? "s" : ""} non renseigné${count > 1 ? "s" : ""} en ${cell.label.toLowerCase()}`,
                );
            }
          }
          const missingConnections = (
            state.declaredConnections[passage.entityId] ?? []
          ).filter(
            (cellId) =>
              !sheet.connections.some((entry) => entry.cellId === cellId),
          );
          if (missingConnections.length > 0)
            missing.push(
              `${missingConnections.length} connexion${missingConnections.length > 1 ? "s" : ""} non renseignée${missingConnections.length > 1 ? "s" : ""}`,
            );
          if (missing.length > 0)
            throw new CommandError("SHEET_INCOMPLETE", missing.join(" ; "));
        }
        sheet.status = "validated";
        sheet.validatedAtMs = Date.now();
        return;
      }
      case "RESOLVE_PROPOSAL": {
        if (context.role !== "president" || context.slotId !== "president")
          throw new CommandError(
            "ROLE_FORBIDDEN",
            "Seul le président peut valider une proposition.",
          );
        const proposal = state.penalties.find(
          ({ id }) => id === command.proposalId,
        );
        if (!proposal)
          throw new CommandError(
            "UNKNOWN_TARGET",
            "Cette proposition est introuvable.",
          );
        if (
          proposal.status !== "proposed" &&
          proposal.status !== "awaiting-president"
        )
          throw new CommandError(
            "BAD_STATE",
            "Cette proposition a déjà été résolue.",
          );
        if (
          proposal.status === "proposed" &&
          this.penaltyRequiresVote(state, proposal)
        )
          throw new CommandError(
            "BAD_STATE",
            "Cette pénalité est soumise au vote du jury.",
          );
        proposal.status = command.decision;
        proposal.resolvedAtMs = Date.now();
        if (command.decision === "validated" && proposal.card === "black") {
          const entity =
            state.info.mode === "kata"
              ? state.competitors.find(({ id }) => id === proposal.entityId)
              : state.teams.find(({ id }) => id === proposal.entityId);
          if (entity) entity.status = "eliminated";
        }
        return;
      }
      case "ADD_CUSTOM_CARD": {
        if (context.role !== "president" || context.slotId !== "president")
          throw new CommandError(
            "ROLE_FORBIDDEN",
            "Seul le président peut ajouter un carton personnalisé.",
          );
        const entity =
          state.info.mode === "kata"
            ? state.competitors.find(({ id }) => id === command.entityId)
            : state.teams.find(({ id }) => id === command.entityId);
        if (!entity)
          throw new CommandError(
            "UNKNOWN_TARGET",
            "Ce participant est introuvable.",
          );
        if (command.passageId !== null) {
          const passage = this.passage(state, command.passageId);
          if (passage.entityId !== command.entityId)
            throw new CommandError(
              "BAD_STATE",
              "Ce passage ne correspond pas au participant.",
            );
        }
        if (!command.customLabel.trim())
          throw new CommandError(
            "BAD_STATE",
            "Le libellé du carton est obligatoire.",
          );
        if ((command.count ?? 1) < 1)
          throw new CommandError(
            "OUT_OF_RANGE",
            "Le nombre de cartons doit être positif.",
          );
        if (
          command.card !== "black" &&
          (command.value === undefined || command.value >= 0)
        )
          throw new CommandError(
            "OUT_OF_RANGE",
            "La valeur du carton doit être négative.",
          );
        const matchingCards =
          state.rulesProfile?.cards.filter(
            ({ color, enabled }) => color === command.card && enabled,
          ) ?? [];
        const requiresVote =
          state.rulesProfile?.vote.votedEvents.includes("cards") === true &&
          matchingCards.some(
            ({ id, requiresVote }) =>
              requiresVote &&
              !state.rulesProfile!.vote.exemptCardIds.includes(id),
          );
        const status = requiresVote ? "proposed" : "validated";
        state.penalties.push({
          id: randomUUID(),
          kind: "card",
          card: command.card,
          penaltyId: null,
          entityId: command.entityId,
          passageId: command.passageId,
          reasonCode: null,
          customLabel: command.customLabel.trim(),
          customValue: command.card === "black" ? null : command.value!,
          count: command.count ?? 1,
          status,
          origin: "president",
          proposedAtMs: Date.now(),
          resolvedAtMs: status === "validated" ? Date.now() : null,
          note: null,
        });
        if (status === "validated" && command.card === "black")
          entity.status = "eliminated";
        return;
      }
      case "OPEN_VOTE": {
        if (context.role !== "table" && context.role !== "president")
          throw new CommandError(
            "ROLE_FORBIDDEN",
            "Seule la table ou le président peut ouvrir un vote.",
          );
        if (context.role === "president" && context.slotId !== "president")
          throw new CommandError(
            "SLOT_NOT_CLAIMED",
            "Sélectionnez d’abord la place du président.",
          );
        if (state.votes.some(({ status }) => status === "open"))
          throw new CommandError(
            "VOTE_ALREADY_OPEN",
            "Un vote est déjà en cours.",
          );
        if (command.subject.kind === "greenCard") {
          this.passage(state, command.subject.passageId);
          const bonus = state.rulesProfile?.bonuses.find(
            ({ id }) => id === "greenCard",
          );
          if (
            !bonus?.requiresVote ||
            !state.rulesProfile?.vote.votedEvents.includes("bonuses")
          )
            throw new CommandError(
              "BAD_STATE",
              "Le carton vert ne requiert pas de vote dans ce règlement.",
            );
        } else {
          const proposalId = command.subject.proposalId;
          const proposal = state.penalties.find(({ id }) => id === proposalId);
          if (!proposal)
            throw new CommandError(
              "UNKNOWN_TARGET",
              "Cette proposition est introuvable.",
            );
          if (
            proposal.status !== "proposed" ||
            !this.penaltyRequiresVote(state, proposal)
          )
            throw new CommandError(
              "BAD_STATE",
              "Cette proposition ne peut pas être soumise au vote.",
            );
        }
        const electorate = state.slots
          .filter(
            ({ slotId, claimed }) =>
              claimed &&
              (slotId.startsWith("judge-") ||
                (slotId === "president" &&
                  state.rulesProfile?.vote.presidentVotes)),
          )
          .map(({ slotId }) => slotId);
        state.votes.push({
          id: randomUUID(),
          subject: command.subject,
          openedBy: context.role,
          openedAtMs: Date.now(),
          electorate,
          ballots: {},
          status: "open",
          closedReason: null,
          result: null,
          closedAtMs: null,
        });
        return;
      }
      case "CAST_VOTE": {
        if (!context.slotId)
          throw new CommandError(
            "SLOT_NOT_CLAIMED",
            "Sélectionnez d’abord votre place dans le jury.",
          );
        const vote = state.votes.find(({ id }) => id === command.voteId);
        if (!vote)
          throw new CommandError("UNKNOWN_TARGET", "Ce vote est introuvable.");
        if (vote.status !== "open")
          throw new CommandError("VOTE_NOT_OPEN", "Ce vote est clos.");
        if (!vote.electorate.includes(context.slotId))
          throw new CommandError(
            "BAD_STATE",
            "Cette place ne fait pas partie de l’électorat.",
          );
        vote.ballots[context.slotId] = command.choice;
        if (vote.electorate.every((slotId) => vote.ballots[slotId]))
          this.closeVote(state, vote, "all-voted", false);
        return;
      }
      case "CLOSE_VOTE": {
        if (context.role !== "president" || context.slotId !== "president")
          throw new CommandError(
            "ROLE_FORBIDDEN",
            "Seul le président peut clore un vote.",
          );
        const vote = state.votes.find(({ id }) => id === command.voteId);
        if (!vote)
          throw new CommandError("UNKNOWN_TARGET", "Ce vote est introuvable.");
        if (vote.status !== "open")
          throw new CommandError("VOTE_NOT_OPEN", "Ce vote est déjà clos.");
        this.closeVote(state, vote, "president", command.cancel === true);
        return;
      }
    }
  }

  public async saveProfile(profile: RulesProfile): Promise<void> {
    const parsed = rulesProfileSchema.safeParse(profile);
    if (!parsed.success)
      throw new CommandError(
        "MALFORMED_MESSAGE",
        "Le fichier n’est pas un profil de règlement valide.",
      );
    this.profiles.set(profile.id, { profile: clone(profile) });
    await this.persistProfile(profile);
  }

  public async duplicateProfile(id: string): Promise<RulesProfile> {
    const original = this.profiles.get(id)?.profile;
    if (!original)
      throw new CommandError("UNKNOWN_TARGET", "Ce profil est introuvable.");
    const profile = clone(original);
    profile.id = randomUUID();
    profile.name = `${profile.name} (copie)`;
    profile.builtin = false;
    profile.revision += 1;
    await this.saveProfile(profile);
    return profile;
  }

  public async deleteProfile(id: string): Promise<void> {
    const profile = this.profiles.get(id)?.profile;
    if (!profile)
      throw new CommandError("UNKNOWN_TARGET", "Ce profil est introuvable.");
    if (profile.builtin)
      throw new CommandError(
        "ROLE_FORBIDDEN",
        "Un profil officiel ne peut pas être supprimé.",
      );
    this.profiles.delete(id);
    await writeFile(
      join(this.dataDirectory, `profile-${id}.deleted`),
      "deleted",
      "utf8",
    );
  }

  public async competitions(): Promise<Array<Record<string, unknown>>> {
    const files = (await readdir(this.dataDirectory)).filter((name) =>
      /^competition-.+\.json$/.test(name),
    );
    const results = await Promise.all(
      files.map(
        async (name) =>
          JSON.parse(
            await readFile(join(this.dataDirectory, name), "utf8"),
          ) as CompetitionState,
      ),
    );
    return results
      .sort((left, right) => {
        if (left.competitionId === this.state?.competitionId) return 1;
        if (right.competitionId === this.state?.competitionId) return -1;
        return left.info.name.localeCompare(right.info.name, "fr");
      })
      .map(({ competitionId, info }) => ({
        competitionId,
        name: info.name,
        mode: info.mode,
        date: info.date,
        status: info.status,
      }));
  }

  public async auditEvents(): Promise<unknown[]> {
    if (!this.state) return [];
    const path = join(
      this.dataDirectory,
      `events-${this.state.competitionId}.jsonl`,
    );
    const content = await readFile(path, "utf8").catch(() => "");
    return content
      .split(/\r?\n/u)
      .filter(Boolean)
      .map((line) => JSON.parse(line) as unknown);
  }

  private async startDemo(mode: Mode, seed: number): Promise<void> {
    if (!Number.isInteger(seed))
      throw new CommandError(
        "OUT_OF_RANGE",
        "La graine de démo doit être un entier.",
      );
    const previous = this.state;
    if (!previous?.info.demo)
      this.previousCompetitionId = previous?.competitionId ?? null;
    const judgesCount = mode === "kata" ? 3 : 7;
    const slots = createSlots(judgesCount).map(
      (slot) =>
        previous?.slots.find(({ slotId }) => slotId === slot.slotId) ?? slot,
    );
    const profile = clone(
      mode === "kata" ? KATA_2025_2026_PROFILE : CHOREO_2025_2026_PROFILE,
    );
    const category = mode === "kata" ? "dulon" : "duel";
    const competitionId = `demo-${mode}-${seed}`;
    const surnames = [
      "MARTIN",
      "DURAND",
      "BERNARD",
      "PETIT",
      "ROBERT",
      "RICHARD",
      "MOREAU",
      "SIMON",
    ];
    const firstNames = [
      "Léa",
      "Hugo",
      "Zoé",
      "Yann",
      "Nora",
      "Émile",
      "Inès",
      "Sacha",
    ];
    const competitors =
      mode === "kata"
        ? surnames.map((lastName, index) => ({
            id: `demo-kata-${seed}-${index + 1}`,
            lastName,
            firstName: firstNames[index]!,
            license: `99999999${String(index + 1).padStart(4, "0")}`,
            club: ["PARIS ASL", "NANTES SL", "LYON SL", "LILLE SL"][index % 4]!,
            ligue: "DEMO",
            birthDate: `199${index}-0${(index % 8) + 1}-15`,
            sex: index % 2 === 0 ? ("F" as const) : ("M" as const),
            nation: "FRA",
            status: "active" as const,
          }))
        : [];
    const teamNames = ["Alpha", "Beta", "Gamma", "Delta"];
    const teams =
      mode === "choreo"
        ? teamNames.map((name, index) => ({
            id: `demo-choreo-${seed}-${index + 1}`,
            name,
            club: ["NANTES SL", "LYON SL", "MARSEILLE SL", "TOULOUSE SL"][
              index
            ]!,
            status: "active" as const,
            members: [0, 1].map((memberIndex) => ({
              id: `demo-member-${seed}-${index + 1}-${memberIndex + 1}`,
              lastName: surnames[index * 2 + memberIndex]!,
              firstName: firstNames[index * 2 + memberIndex]!,
              license: `88888888${String(index * 2 + memberIndex + 1).padStart(4, "0")}`,
              role: "competitor" as const,
              isCaptain: memberIndex === 0,
            })),
          }))
        : [];
    const ids = seededShuffle(
      mode === "kata"
        ? competitors.map(({ id }) => id)
        : teams.map(({ id }) => id),
      seed,
    );
    const passage = (
      run: "run1" | "run2",
      entityId: string,
      order: number,
    ): Passage => ({
      id: `p-${run}-${entityId}`,
      run,
      entityId,
      order,
      status: "pending",
      startedAtMs: null,
      endedAtMs: null,
      recordedTimes: {
        durationMs: null,
        performanceMs: null,
        oppositionMs: null,
      },
      timePenaltySuggestion: [],
    });
    this.state = {
      schemaVersion: 1,
      revision: this.revision,
      competitionId,
      info: {
        name: mode === "kata" ? "Démo Kata" : "Démo Chorégraphie",
        mode,
        category,
        date: "2026-03-14",
        level: "national",
        judgesCount,
        presidentScores: false,
        status: "setup",
        demo: true,
      },
      rulesProfile: profile,
      competitors,
      teams,
      cellOrders:
        mode === "kata" && profile.units.kind === "fixedCells"
          ? Object.fromEntries(
              competitors.map(({ id }) => [
                id,
                profile.units.kind === "fixedCells"
                  ? profile.units.cells.map((cell) => cell.id)
                  : [],
              ]),
            )
          : {},
      declaredConnections: {},
      choreoProjects:
        mode === "choreo"
          ? Object.fromEntries(
              teams.map(({ id, name }) => [
                id,
                {
                  title: `Projet ${name}`,
                  phrases: ["simple", "complex", "advanced", "advanced"].map(
                    (classification, index) => ({
                      index,
                      label: `Phrase ${index + 1}`,
                      classification: classification as
                        "simple" | "complex" | "advanced",
                    }),
                  ),
                  announcedPerformanceMs: 180_000,
                  announcedOppositionMs: 110_000,
                  notes: "Données fictives d’entraînement",
                },
              ]),
            )
          : {},
      runs: { run1: { status: "pending" }, run2: { status: "pending" } },
      passages: [
        ...ids.map((id, index) => passage("run1", id, index + 1)),
        ...(mode === "kata"
          ? ids.map((id, index) => passage("run2", id, index + 1))
          : []),
      ],
      conduct: {
        currentRun: null,
        currentPassageId: null,
        currentPhraseIndex: null,
        timers: {
          passage: emptyTimer(),
          performance: emptyTimer(),
          opposition: emptyTimer(),
        },
      },
      scoresheets: [],
      penalties: [],
      votes: [],
      corrections: [],
      slots,
      publicDisplay: { publishedPassageIds: [] },
    };
    await this.persistSession();
  }

  private requireState(): CompetitionState {
    if (!this.state)
      throw new CommandError(
        "NO_COMPETITION",
        "Aucune compétition n’est chargée.",
      );
    return this.state;
  }

  private assertMode(state: CompetitionState, mode: "kata" | "choreo"): void {
    if (state.info.mode !== mode)
      throw new CommandError(
        "WRONG_MODE",
        "Cette action ne correspond pas au mode de la compétition.",
      );
  }

  private passage(state: CompetitionState, passageId: string) {
    const passage = state.passages.find(({ id }) => id === passageId);
    if (!passage)
      throw new CommandError("UNKNOWN_TARGET", "Ce passage est introuvable.");
    return passage;
  }

  private choreoScorePassage(
    state: CompetitionState,
    context: { role: Role; slotId: SlotId | null },
    passageId: string,
  ): Passage {
    if (
      (context.role !== "judge" ||
        context.slotId?.startsWith("judge-") !== true) &&
      !(
        context.role === "president" &&
        context.slotId === "president" &&
        state.info.presidentScores
      )
    )
      throw new CommandError(
        "ROLE_FORBIDDEN",
        "Ce rôle ne tient pas de feuille de notation.",
      );
    this.assertMode(state, "choreo");
    const passage = this.passage(state, passageId);
    if (passage.status === "pending")
      throw new CommandError(
        "BAD_STATE",
        "Ce passage n’a pas encore été lancé.",
      );
    return passage;
  }

  private assertChoreoPhrase(
    state: CompetitionState,
    entityId: string,
    phraseIndex: number,
  ): void {
    const phrases = state.choreoProjects[entityId]?.phrases ?? [];
    if (
      !Number.isInteger(phraseIndex) ||
      phraseIndex < 0 ||
      phraseIndex >= phrases.length
    )
      throw new CommandError("OUT_OF_RANGE", "Cette phrase n’existe pas.");
  }

  private assertPhraseAvailable(
    state: CompetitionState,
    status: Passage["status"],
    phraseIndex: number,
  ): void {
    if (
      status === "running" &&
      (state.conduct.currentPhraseIndex === null ||
        phraseIndex > state.conduct.currentPhraseIndex)
    )
      throw new CommandError(
        "BAD_STATE",
        "Cette phrase n’est pas encore en cours.",
      );
  }

  private assertCriterionValue(criterion: CriterionDef, value: number): void {
    const minimum =
      criterion.input.kind === "levels"
        ? Math.min(...criterion.input.levels.map((level) => level.value))
        : criterion.input.min;
    const valid =
      criterion.input.kind === "levels"
        ? criterion.input.levels.some((level) => level.value === value)
        : criterion.input.kind === "integer"
          ? Number.isInteger(value)
          : Math.abs(
              (value - criterion.input.min) / criterion.input.stepValue -
                Math.round(
                  (value - criterion.input.min) / criterion.input.stepValue,
                ),
            ) < 1e-9;
    if (
      !Number.isFinite(value) ||
      value < minimum ||
      value > criterion.max ||
      !valid
    )
      throw new CommandError(
        "OUT_OF_RANGE",
        "Cette valeur n’appartient pas à l’échelle.",
      );
  }

  private assertTimerMode(
    state: CompetitionState,
    timer: "passage" | "performance" | "opposition",
  ): void {
    const allowed =
      state.info.mode === "kata"
        ? timer === "passage"
        : timer === "performance" || timer === "opposition";
    if (!allowed)
      throw new CommandError(
        "WRONG_MODE",
        "Ce chronomètre ne correspond pas au mode de la compétition.",
      );
  }

  private assertPassageRunning(state: CompetitionState): void {
    const passage = state.passages.find(
      ({ id }) => id === state.conduct.currentPassageId,
    );
    if (!passage || passage.status !== "running")
      throw new CommandError(
        "BAD_STATE",
        "Un passage doit être en cours pour piloter le chronomètre.",
      );
  }

  private stopTimer(timer: TimerState): void {
    if (timer.status === "running") timer.accumulatedMs = this.elapsed(timer);
    if (timer.status !== "idle") timer.status = "paused";
    timer.startedAtServerMs = null;
  }

  private finishOppositionGrace(state: CompetitionState): void {
    const timer = state.conduct.timers.opposition;
    if (timer.lastStoppedAtServerMs === null) return;
    const category = state.rulesProfile?.categories.find(
      ({ id }) => id === state.info.category,
    );
    const timing = category?.timing.find(
      ({ runId }) => runId === "performance",
    );
    const graceMs = (timing?.opposition?.graceSeconds ?? 0) * 1_000;
    timer.accumulatedMs += Math.min(
      Date.now() - timer.lastStoppedAtServerMs,
      graceMs,
    );
    timer.lastStoppedAtServerMs = null;
  }

  private updateTimePenaltySuggestions(
    state: CompetitionState,
    passage: Passage,
  ): void {
    passage.timePenaltySuggestion = [];
    if (state.info.mode !== "choreo") return;
    const profile = state.rulesProfile;
    const category = profile?.categories.find(
      ({ id }) => id === state.info.category,
    );
    const timing = category?.timing.find(
      ({ runId }) => runId === "performance",
    );
    const performanceMs = passage.recordedTimes.performanceMs;
    if (!profile || !timing || performanceMs === null) return;
    const performanceSeconds = performanceMs / 1_000;
    for (const formula of profile.formulaPenalties) {
      let measure = 0;
      if (formula.input === "overDurationSeconds")
        measure = Math.max(
          0,
          performanceSeconds - (timing.maxSeconds ?? Infinity),
        );
      else if (formula.input === "underDurationSeconds")
        measure = Math.max(0, (timing.minSeconds ?? 0) - performanceSeconds);
      else if (
        timing.opposition &&
        passage.recordedTimes.oppositionMs !== null &&
        performanceSeconds > 0
      )
        measure = Math.max(
          0,
          timing.opposition.minPercentOfPerformance -
            (passage.recordedTimes.oppositionMs / performanceMs) * 100,
        );
      if (measure <= 1e-9) continue;
      const count =
        formula.unit.kind === "startedSlice"
          ? Math.ceil((measure - 1e-9) / formula.unit.sliceSeconds)
          : Math.ceil(measure - 1e-9);
      const card = profile.cards.find(
        (candidate) =>
          candidate.effect.kind === "formula" &&
          candidate.effect.formulaPenaltyId === formula.id,
      );
      const roundedMeasure = Number(measure.toFixed(1));
      const detail =
        formula.input === "overDurationSeconds"
          ? `Dépassement ${roundedMeasure.toLocaleString("fr-FR")} s → carton rouge ×${count} (−${count})`
          : formula.input === "underDurationSeconds"
            ? `Durée minimale non atteinte de ${roundedMeasure.toLocaleString("fr-FR")} s → carton rouge ×${count} (−${count})`
            : `${count} % d’opposition manquant${count > 1 ? "s" : ""} → −${count}`;
      passage.timePenaltySuggestion.push({
        reasonCode: card?.id ?? formula.id,
        card: card?.color === "red" ? "red" : null,
        count,
        detail,
      });
    }
  }

  private penaltyRequiresVote(
    state: CompetitionState,
    proposal: PenaltyEntry,
  ): boolean {
    const profile = state.rulesProfile;
    if (!profile) return false;
    if (proposal.kind === "fixed-penalty") {
      const definition = profile.fixedPenalties.find(
        ({ id }) => id === proposal.penaltyId,
      );
      return (
        definition?.requiresVote === true &&
        profile.vote.votedEvents.includes("fixedPenalties")
      );
    }
    if (proposal.reasonCode === "greenCard")
      return profile.vote.votedEvents.includes("bonuses");
    const definition = profile.cards.find(
      ({ id }) => id === proposal.reasonCode,
    );
    if (definition)
      return (
        definition.requiresVote &&
        profile.vote.votedEvents.includes("cards") &&
        !profile.vote.exemptCardIds.includes(definition.id)
      );
    return profile.vote.votedEvents.includes("cards");
  }

  private closeVote(
    state: CompetitionState,
    vote: CompetitionState["votes"][number],
    reason: "president" | "all-voted",
    cancelled: boolean,
  ): void {
    vote.status = "closed";
    vote.closedAtMs = Date.now();
    if (cancelled) {
      vote.closedReason = "cancelled";
      vote.result = null;
      return;
    }
    vote.closedReason = reason;
    const yes = Object.values(vote.ballots).filter(
      (choice) => choice === "for",
    ).length;
    vote.result =
      yes > Math.floor(vote.electorate.length / 2) ? "accepted" : "rejected";
    if (vote.subject.kind === "penalty") {
      const proposalId = vote.subject.proposalId;
      const proposal = state.penalties.find(({ id }) => id === proposalId);
      if (proposal)
        proposal.status =
          vote.result === "accepted" ? "awaiting-president" : "rejected";
      return;
    }
    if (vote.result !== "accepted") return;
    const passage = this.passage(state, vote.subject.passageId);
    state.penalties.push({
      id: randomUUID(),
      kind: "card",
      card: "green",
      penaltyId: null,
      entityId: passage.entityId,
      passageId: passage.id,
      reasonCode: "greenCard",
      customLabel: null,
      customValue: null,
      count: 1,
      status: "awaiting-president",
      origin: "vote",
      proposedAtMs: vote.openedAtMs,
      resolvedAtMs: null,
      note: null,
    });
  }

  private scorePassage(
    state: CompetitionState,
    context: { role: Role; slotId: SlotId | null },
    passageId: string,
    run?: "run1" | "run2",
  ) {
    if (
      (context.role !== "judge" ||
        context.slotId?.startsWith("judge-") !== true) &&
      !(
        context.role === "president" &&
        context.slotId === "president" &&
        state.info.presidentScores
      )
    )
      throw new CommandError(
        "ROLE_FORBIDDEN",
        "Ce rôle ne tient pas de feuille de notation.",
      );
    const passage = this.passage(state, passageId);
    if (passage.status === "pending")
      throw new CommandError(
        "BAD_STATE",
        "Ce passage n’a pas encore été lancé.",
      );
    if (
      state.info.mode !== "kata" ||
      (run !== undefined && passage.run !== run)
    )
      throw new CommandError(
        "WRONG_MODE",
        "Cette saisie ne correspond pas au passage.",
      );
    return passage;
  }

  private kataCell(state: CompetitionState, cellId: string) {
    if (state.rulesProfile?.units.kind !== "fixedCells")
      throw new CommandError(
        "WRONG_MODE",
        "Le règlement ne contient pas de cellules kata.",
      );
    const cell = state.rulesProfile.units.cells.find(({ id }) => id === cellId);
    if (!cell)
      throw new CommandError("UNKNOWN_TARGET", "Cette cellule n’existe pas.");
    return cell;
  }

  private sheet(
    state: CompetitionState,
    slotId: SlotId | null,
    passageId: string,
  ): Scoresheet {
    if (!slotId)
      throw new CommandError(
        "SLOT_NOT_CLAIMED",
        "Sélectionnez d’abord votre place dans le jury.",
      );
    let sheet = state.scoresheets.find(
      ({ judgeSlotId, passageId: id }) =>
        judgeSlotId === slotId && id === passageId,
    );
    if (!sheet) {
      sheet = newScoresheet(slotId, passageId);
      state.scoresheets.push(sheet);
    }
    return sheet;
  }

  private ensureDraft(sheet: Scoresheet): void {
    if (sheet.status === "validated")
      throw new CommandError(
        "SHEET_VALIDATED",
        "Cette feuille est déjà validée.",
      );
  }

  private applyScorePatch(
    sheet: Scoresheet,
    patch: ScorePatch,
    state: CompetitionState,
  ): void {
    if (patch.op === "ADD_DEDUCTION") {
      const cell = this.kataCell(state, patch.cellId);
      if (patch.passIndex < 0 || patch.passIndex >= cell.passCount)
        throw new CommandError("OUT_OF_RANGE", "Cette passe n’existe pas.");
      const component = state.rulesProfile?.components.find(
        (candidate) => candidate.kind === "subtractive",
      );
      const definition =
        component?.kind === "subtractive"
          ? component.deductions.find(({ id }) => id === patch.criterionId)
          : undefined;
      if (!definition)
        throw new CommandError(
          "UNKNOWN_TARGET",
          "Ce critère de retrait n’existe pas.",
        );
      sheet.deductions.push({
        id: randomUUID(),
        cellId: patch.cellId,
        passIndex: patch.passIndex,
        criterionId: patch.criterionId,
        value: definition.value,
        atMs: Date.now(),
      });
    } else if (patch.op === "REMOVE_DEDUCTION") {
      if (!sheet.deductions.some(({ id }) => id === patch.deductionId))
        throw new CommandError("UNKNOWN_TARGET", "Ce retrait n’existe pas.");
      sheet.deductions = sheet.deductions.filter(
        ({ id }) => id !== patch.deductionId,
      );
    } else if (patch.op === "SET_ENGAGEMENT") {
      this.kataCell(state, patch.cellId);
      const component = state.rulesProfile?.components.find(
        (candidate) =>
          candidate.kind === "additiveGrid" && candidate.runId === "run2",
      );
      const criterion =
        component?.kind === "additiveGrid"
          ? component.criteria.find(({ id }) => id === patch.criterionId)
          : undefined;
      if (!criterion)
        throw new CommandError(
          "UNKNOWN_TARGET",
          "Ce critère d’engagement n’existe pas.",
        );
      const minimum =
        criterion.input.kind === "levels"
          ? Math.min(...criterion.input.levels.map(({ value }) => value))
          : criterion.input.min;
      if (patch.value < minimum || patch.value > criterion.max)
        throw new CommandError(
          "OUT_OF_RANGE",
          "Cette valeur n’appartient pas à l’échelle.",
        );
      sheet.engagement = sheet.engagement.filter(
        ({ cellId, criterionId }) =>
          cellId !== patch.cellId || criterionId !== patch.criterionId,
      );
      sheet.engagement.push({
        cellId: patch.cellId,
        criterionId: patch.criterionId,
        value: patch.value,
      });
    } else if (patch.op === "SET_PASS_MISSED") {
      const cell = this.kataCell(state, patch.cellId);
      if (patch.passIndex < 0 || patch.passIndex >= cell.passCount)
        throw new CommandError("OUT_OF_RANGE", "Cette passe n’existe pas.");
      sheet.missedPasses = sheet.missedPasses.filter(
        ({ cellId, passIndex }) =>
          cellId !== patch.cellId || passIndex !== patch.passIndex,
      );
      if (patch.missed)
        sheet.missedPasses.push({
          cellId: patch.cellId,
          passIndex: patch.passIndex,
        });
    } else if (patch.op === "SET_CONNECTION") {
      this.kataCell(state, patch.cellId);
      sheet.connections = sheet.connections.filter(
        ({ cellId }) => cellId !== patch.cellId,
      );
      sheet.connections.push({ cellId: patch.cellId, value: patch.value });
    } else if (patch.op === "SET_PHRASE_SCORE") {
      const passage = this.passage(state, sheet.passageId);
      this.assertMode(state, "choreo");
      this.assertChoreoPhrase(state, passage.entityId, patch.phraseIndex);
      const component = state.rulesProfile?.components.find(
        (candidate) => candidate.kind === "perUnitGrid",
      );
      const criterion =
        component?.kind === "perUnitGrid"
          ? component.criteria.find(({ id }) => id === patch.criterionId)
          : undefined;
      if (!criterion)
        throw new CommandError(
          "UNKNOWN_TARGET",
          "Ce critère technique n’existe pas.",
        );
      this.assertCriterionValue(criterion, patch.value);
      sheet.phraseScores = sheet.phraseScores.filter(
        ({ phraseIndex, criterionId }) =>
          phraseIndex !== patch.phraseIndex ||
          criterionId !== patch.criterionId,
      );
      sheet.phraseScores.push({
        phraseIndex: patch.phraseIndex,
        criterionId: patch.criterionId,
        value: patch.value,
      });
    } else if (patch.op === "SET_PHRASE_MISSED") {
      const passage = this.passage(state, sheet.passageId);
      this.assertMode(state, "choreo");
      this.assertChoreoPhrase(state, passage.entityId, patch.phraseIndex);
      sheet.missedPhrases = sheet.missedPhrases.filter(
        (index) => index !== patch.phraseIndex,
      );
      if (patch.missed) sheet.missedPhrases.push(patch.phraseIndex);
    } else if (patch.op === "SET_ARTISTIC") {
      this.assertMode(state, "choreo");
      const component = state.rulesProfile?.components.find(
        (candidate) =>
          candidate.kind === "additiveGrid" && candidate.per === "performance",
      );
      const criterion =
        component?.kind === "additiveGrid"
          ? component.criteria.find(({ id }) => id === patch.criterionId)
          : undefined;
      if (!criterion)
        throw new CommandError(
          "UNKNOWN_TARGET",
          "Ce critère artistique n’existe pas.",
        );
      this.assertCriterionValue(criterion, patch.value);
      sheet.artistic = sheet.artistic.filter(
        ({ criterionId }) => criterionId !== patch.criterionId,
      );
      sheet.artistic.push({
        criterionId: patch.criterionId,
        value: patch.value,
      });
    }
  }

  private elapsed(timer: TimerState): number {
    return (
      timer.accumulatedMs +
      (timer.status === "running" && timer.startedAtServerMs !== null
        ? Date.now() - timer.startedAtServerMs
        : 0)
    );
  }

  private async appendEvent(
    context: { cmdId: string; role: Role; slotId: SlotId | null },
    command: Command,
  ): Promise<void> {
    if (!this.state) return;
    const path = join(
      this.dataDirectory,
      `events-${this.state.competitionId}.jsonl`,
    );
    await appendFile(
      path,
      `${JSON.stringify({ atMs: Date.now(), revision: this.state.revision, ...context, cmd: command, state: this.state })}\n`,
      { encoding: "utf8", flush: true },
    );
    if (
      process.env.NODE_ENV === "test" &&
      process.env.KCSL_TEST_CRASH_POINT === "after-journal-before-snapshot" &&
      (process.env.KCSL_TEST_CRASH_COMMAND === undefined ||
        process.env.KCSL_TEST_CRASH_COMMAND === command.kind)
    ) {
      process.kill(process.pid, "SIGKILL");
      await new Promise<never>(() => undefined);
    }
  }

  private async atomicJson(
    path: string,
    value: unknown,
    durable = true,
  ): Promise<void> {
    const temporary = `${path}.${randomUUID()}.tmp`;
    const content = JSON.stringify(value, null, 2);
    const crashDuringSnapshot =
      process.env.NODE_ENV === "test" &&
      process.env.KCSL_TEST_CRASH_POINT === "mid-snapshot-before-rename" &&
      path.includes("competition-") &&
      (process.env.KCSL_TEST_CRASH_COMMAND === undefined ||
        process.env.KCSL_TEST_CRASH_COMMAND === this.activeCommandKind);
    await writeFile(
      temporary,
      crashDuringSnapshot
        ? content.slice(0, Math.ceil(content.length / 2))
        : content,
      {
        encoding: "utf8",
        flush: durable,
      },
    );
    if (crashDuringSnapshot) {
      process.kill(process.pid, "SIGKILL");
      await new Promise<never>(() => undefined);
    }
    for (let attempt = 0; ; attempt += 1) {
      try {
        await rename(temporary, path);
        return;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (
          attempt >= 4 ||
          (code !== "EPERM" && code !== "EACCES" && code !== "EBUSY")
        ) {
          await rm(temporary, { force: true }).catch(() => undefined);
          throw error;
        }
        await new Promise((resolveRetry) =>
          setTimeout(resolveRetry, 10 * (attempt + 1)),
        );
      }
    }
  }

  private async persistCompetition(): Promise<void> {
    if (!this.state) return;
    await this.atomicJson(
      join(this.dataDirectory, `competition-${this.state.competitionId}.json`),
      this.state,
      false,
    );
    if (this.persistedCurrentCompetitionId !== this.state.competitionId) {
      await this.atomicJson(join(this.dataDirectory, "current.json"), {
        competitionId: this.state.competitionId,
      });
      this.persistedCurrentCompetitionId = this.state.competitionId;
    }
  }

  private async rotateJournal(): Promise<void> {
    if (!this.state) return;
    const path = join(
      this.dataDirectory,
      `events-${this.state.competitionId}.jsonl`,
    );
    const lines = (await readFile(path, "utf8").catch(() => ""))
      .split(/\r?\n/u)
      .filter(Boolean);
    if (lines.length <= ApplicationStore.MAX_PROCESSED_COMMAND_IDS) return;
    const previous = `${path}.1`;
    await rm(previous, { force: true });
    await rename(path, previous);
    await writeFile(path, "", { encoding: "utf8", flush: true });
  }

  private async persistProfile(profile: RulesProfile): Promise<void> {
    await this.atomicJson(
      join(this.dataDirectory, `profile-${profile.id}.json`),
      profile,
    );
  }

  private async loadProfiles(): Promise<void> {
    for (const name of await readdir(this.dataDirectory)) {
      if (!/^profile-.+\.json$/.test(name)) continue;
      const profile = JSON.parse(
        await readFile(join(this.dataDirectory, name), "utf8"),
      ) as RulesProfile;
      if (rulesProfileSchema.safeParse(profile).success)
        this.profiles.set(profile.id, { profile });
    }
  }

  private async loadSession(): Promise<void> {
    const path = join(this.dataDirectory, "server-session.json");
    const existing = await readFile(path, "utf8")
      .then(
        (text) =>
          JSON.parse(text) as {
            accessCode: string;
            processedCommandIds?: string[];
            previousCompetitionId?: string | null;
            tokens?: Array<[string, { role: Role; slotId: SlotId | null }]>;
          },
      )
      .catch(() => null);
    this.accessCode = existing?.accessCode ?? this.generateAccessCode();
    this.previousCompetitionId = existing?.previousCompetitionId ?? null;
    for (const cmdId of existing?.processedCommandIds ?? []) {
      this.rememberCommandId(cmdId);
    }
    for (const [token, binding] of existing?.tokens ?? []) {
      this.tokens.set(token, binding);
    }
    await this.persistSession();
  }

  private async persistSession(): Promise<void> {
    await this.atomicJson(join(this.dataDirectory, "server-session.json"), {
      schemaVersion: 1,
      accessCode: this.accessCode,
      processedCommandIds: [...this.processedCommandIds],
      previousCompetitionId: this.previousCompetitionId,
      tokens: [...this.tokens.entries()],
    });
  }

  private generateAccessCode(): string {
    const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    return Array.from(
      { length: 6 },
      () => alphabet[randomInt(alphabet.length)],
    ).join("");
  }

  private async loadLatestCompetition(): Promise<void> {
    const current = await readFile(
      join(this.dataDirectory, "current.json"),
      "utf8",
    )
      .then((text) => JSON.parse(text) as { competitionId: string })
      .catch(() => null);
    if (current) {
      this.persistedCurrentCompetitionId = current.competitionId;
      await this.loadCompetition(current.competitionId).catch(() => undefined);
    }
  }

  private async loadCompetition(id: string): Promise<void> {
    const path = join(this.dataDirectory, `competition-${id}.json`);
    let loaded = await readFile(path, "utf8")
      .then((text) => JSON.parse(text) as CompetitionState)
      .catch(() => null);
    const journalPath = join(this.dataDirectory, `events-${id}.jsonl`);
    const events = `${await readFile(`${journalPath}.1`, "utf8").catch(() => "")}${await readFile(journalPath, "utf8").catch(() => "")}`;
    for (const line of events.split(/\r?\n/u).filter(Boolean)) {
      try {
        const event = JSON.parse(line) as {
          cmdId?: string;
          revision?: number;
          state?: CompetitionState;
        };
        if (
          event.state?.schemaVersion === 1 &&
          typeof event.revision === "number" &&
          (!loaded || event.revision > loaded.revision)
        )
          loaded = event.state;
        if (
          event.cmdId &&
          typeof event.revision === "number" &&
          loaded &&
          event.revision <= loaded.revision
        )
          this.rememberCommandId(event.cmdId);
      } catch {
        // Une dernière ligne tronquée est ignorée ; le dernier état complet reste valide.
      }
    }
    if (!loaded || loaded.schemaVersion !== 1)
      throw new CommandError(
        "UNKNOWN_TARGET",
        "Le fichier de compétition est absent ou corrompu.",
      );
    this.state = loaded;
    this.revision = Math.max(this.revision, loaded.revision);
    await this.persistCompetition();
  }
}
