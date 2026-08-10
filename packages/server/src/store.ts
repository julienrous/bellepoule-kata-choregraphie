import {
  CHOREO_2025_2026_PROFILE,
  KATA_2025_2026_PROFILE,
  rulesProfileSchema,
  type Command,
  type CompetitionState,
  type ErrorCode,
  type Role,
  type RulesProfile,
  type ScorePatch,
  type Scoresheet,
  type SlotId,
  type TimerState,
} from "@kcsl/shared";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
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

export class ApplicationStore {
  public state: CompetitionState | null = null;
  public readonly profiles = new Map<string, StoredProfile>();
  public readonly tokens = new Map<
    string,
    { role: Role; slotId: SlotId | null }
  >();
  public readonly processedCommandIds = new Set<string>();
  public accessCode = "";
  private revision = 0;

  public constructor(public readonly dataDirectory: string) {}

  public async initialize(): Promise<void> {
    await mkdir(this.dataDirectory, { recursive: true });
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

  public createToken(role: Role): string {
    const token = randomBytes(16).toString("hex");
    this.tokens.set(token, { role, slotId: null });
    return token;
  }

  public async apply(
    command: Command,
    context: { cmdId: string; role: Role; slotId: SlotId | null },
  ): Promise<CompetitionState> {
    if (context.role === "public") {
      throw new CommandError(
        "ROLE_FORBIDDEN",
        "L’écran public est en lecture seule.",
      );
    }
    if (
      context.role !== "table" &&
      ![
        "CLAIM_SLOT",
        "SUBMIT_DEDUCTION",
        "MARK_PASS_MISSED",
        "UNMARK_PASS_MISSED",
        "SET_ENGAGEMENT_SCORE",
        "SET_CONNECTION_SCORE",
        "VALIDATE_SCORESHEET",
        "RESOLVE_PROPOSAL",
      ].includes(command.kind)
    ) {
      throw new CommandError(
        "ROLE_FORBIDDEN",
        "Cette action n’est pas autorisée pour ce rôle.",
      );
    }
    if (context.role === "table" && command.kind === "CLAIM_SLOT") {
      throw new CommandError(
        "ROLE_FORBIDDEN",
        "La table ne peut pas réclamer un slot de juge.",
      );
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
    } else {
      const state = this.requireState();
      this.applyToState(state, command, context);
    }

    const state = this.requireState();
    this.revision += 1;
    state.revision = this.revision;
    await this.appendEvent(context, command);
    await this.persistCompetition();
    this.processedCommandIds.add(context.cmdId);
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
          command.team.members.filter(({ isCaptain }) => isCaptain).length !== 1
        ) {
          throw new CommandError(
            "BAD_STATE",
            "Une équipe doit avoir exactement un capitaine.",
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
        state.runs[command.run].status = "running";
        state.conduct.currentRun = command.run;
        state.info.status = "running";
        return;
      case "PAUSE_RUN":
        state.runs[command.run].status = "paused";
        return;
      case "END_RUN":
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
        return;
      }
      case "PAUSE_PASSAGE":
        this.passage(state, command.passageId).status = "paused";
        return;
      case "END_PASSAGE": {
        const passage = this.passage(state, command.passageId);
        passage.status = "done";
        passage.endedAtMs = Date.now();
        passage.recordedTimes.durationMs ??= this.elapsed(
          state.conduct.timers.passage,
        );
        state.conduct.currentPassageId = null;
        return;
      }
      case "TIMER_START": {
        const timer = state.conduct.timers[command.timer];
        if (timer.status !== "running") {
          timer.status = "running";
          timer.startedAtServerMs = Date.now();
        }
        return;
      }
      case "TIMER_STOP": {
        const timer = state.conduct.timers[command.timer];
        timer.accumulatedMs = this.elapsed(timer);
        timer.status = "paused";
        timer.startedAtServerMs = null;
        timer.lastStoppedAtServerMs = Date.now();
        return;
      }
      case "TIMER_ADJUST": {
        const timer = state.conduct.timers[command.timer];
        timer.accumulatedMs = Math.max(
          0,
          timer.accumulatedMs + command.deltaMs,
        );
        return;
      }
      case "TIMER_RESET":
        state.conduct.timers[command.timer] = emptyTimer();
        return;
      case "PROPOSE_CARD":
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
        if (slot.claimed && !command.force)
          throw new CommandError("SLOT_TAKEN", "Ce slot est déjà attribué.");
        slot.claimed = true;
        slot.connected = true;
        slot.displayName = command.displayName?.trim() || slot.slotId;
        slot.lastSeenMs = Date.now();
        return;
      }
      case "SUBMIT_DEDUCTION": {
        const sheet = this.sheet(state, context.slotId, command.passageId);
        this.ensureDraft(sheet);
        const component = state.rulesProfile?.components.find(
          (candidate) => candidate.kind === "subtractive",
        );
        const definition =
          component?.kind === "subtractive"
            ? component.deductions.find(({ id }) => id === command.criterionId)
            : undefined;
        sheet.deductions.push({
          id: randomUUID(),
          cellId: command.cellId,
          passIndex: command.passIndex,
          criterionId: command.criterionId,
          value: definition?.value ?? 0,
          atMs: Date.now(),
        });
        return;
      }
      case "MARK_PASS_MISSED":
      case "UNMARK_PASS_MISSED": {
        const sheet = this.sheet(state, context.slotId, command.passageId);
        this.ensureDraft(sheet);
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
      case "VALIDATE_SCORESHEET": {
        const sheet = this.sheet(state, context.slotId, command.passageId);
        sheet.status = "validated";
        sheet.validatedAtMs = Date.now();
        return;
      }
      case "RESOLVE_PROPOSAL": {
        if (context.role !== "president")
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
    return results.map(({ competitionId, info }) => ({
      competitionId,
      name: info.name,
      mode: info.mode,
      date: info.date,
      status: info.status,
    }));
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
      const component = state.rulesProfile?.components.find(
        (candidate) => candidate.kind === "subtractive",
      );
      const definition =
        component?.kind === "subtractive"
          ? component.deductions.find(({ id }) => id === patch.criterionId)
          : undefined;
      sheet.deductions.push({
        id: randomUUID(),
        cellId: patch.cellId,
        passIndex: patch.passIndex,
        criterionId: patch.criterionId,
        value: definition?.value ?? 0,
        atMs: Date.now(),
      });
    } else if (patch.op === "REMOVE_DEDUCTION") {
      sheet.deductions = sheet.deductions.filter(
        ({ id }) => id !== patch.deductionId,
      );
    } else if (patch.op === "SET_ENGAGEMENT") {
      sheet.engagement = sheet.engagement.filter(
        ({ cellId, criterionId }) =>
          cellId !== patch.cellId || criterionId !== patch.criterionId,
      );
      sheet.engagement.push({
        cellId: patch.cellId,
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
    const previous = await readFile(path, "utf8").catch(() => "");
    await writeFile(
      path,
      `${previous}${JSON.stringify({ atMs: Date.now(), revision: this.state.revision, ...context, cmd: command })}\n`,
      "utf8",
    );
  }

  private async atomicJson(path: string, value: unknown): Promise<void> {
    const temporary = `${path}.tmp`;
    await writeFile(temporary, JSON.stringify(value, null, 2), "utf8");
    await rename(temporary, path);
  }

  private async persistCompetition(): Promise<void> {
    if (!this.state) return;
    await this.atomicJson(
      join(this.dataDirectory, `competition-${this.state.competitionId}.json`),
      this.state,
    );
    await this.atomicJson(join(this.dataDirectory, "current.json"), {
      competitionId: this.state.competitionId,
    });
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
      .then((text) => JSON.parse(text) as { accessCode: string })
      .catch(() => null);
    this.accessCode = existing?.accessCode ?? this.generateAccessCode();
    await this.atomicJson(path, {
      schemaVersion: 1,
      accessCode: this.accessCode,
    });
  }

  private generateAccessCode(): string {
    const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    return Array.from(
      randomBytes(6),
      (value) => alphabet[value % alphabet.length],
    ).join("");
  }

  private async loadLatestCompetition(): Promise<void> {
    const current = await readFile(
      join(this.dataDirectory, "current.json"),
      "utf8",
    )
      .then((text) => JSON.parse(text) as { competitionId: string })
      .catch(() => null);
    if (current)
      await this.loadCompetition(current.competitionId).catch(() => undefined);
  }

  private async loadCompetition(id: string): Promise<void> {
    const path = join(this.dataDirectory, `competition-${id}.json`);
    const loaded = await readFile(path, "utf8")
      .then((text) => JSON.parse(text) as CompetitionState)
      .catch(() => null);
    if (!loaded || loaded.schemaVersion !== 1)
      throw new CommandError(
        "UNKNOWN_TARGET",
        "Le fichier de compétition est absent ou corrompu.",
      );
    this.state = loaded;
    this.revision = Math.max(this.revision, loaded.revision);
  }
}
