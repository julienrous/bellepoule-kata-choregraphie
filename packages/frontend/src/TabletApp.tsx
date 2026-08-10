import type {
  Command,
  CompetitionState,
  Deduction,
  Passage,
  Scoresheet,
} from "@kcsl/shared";
import { useEffect, useRef, useState } from "react";

import { useTabletConnection } from "./lib/tablet-client";

type JudgeView = "list" | "entry" | "summary";

const deductionShortLabels: Record<string, string> = {
  bladePath: "Trajectoires",
  coordination: "Coordination",
  form: "Forme",
  placement: "Espace",
  posture: "Posture",
};

function entityName(state: CompetitionState, entityId: string): string {
  const competitor = state.competitors.find(({ id }) => id === entityId);
  return competitor
    ? `${competitor.lastName} ${competitor.firstName}`
    : (state.teams.find(({ id }) => id === entityId)?.name ??
        "Participant inconnu");
}

function emptySheet(slotId: string, passageId: string): Scoresheet {
  return {
    judgeSlotId: slotId,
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

function technicalTotal(state: CompetitionState, sheet: Scoresheet): number {
  if (
    state.rulesProfile?.units.kind !== "fixedCells" ||
    state.rulesProfile.units.cellValuePolicy.kind !== "equalShare"
  )
    return 0;
  const cells = state.rulesProfile.units.cells;
  const cellMax =
    state.rulesProfile.units.cellValuePolicy.totalPoints / cells.length;
  return cells.reduce((total, cell) => {
    const deductions = sheet.deductions
      .filter(({ cellId }) => cellId === cell.id)
      .reduce((sum, { value }) => sum + value, 0);
    const missed = sheet.missedPasses.filter(
      ({ cellId }) => cellId === cell.id,
    ).length;
    return (
      total +
      Math.max(0, cellMax + deductions - missed * (cellMax / cell.passCount))
    );
  }, 0);
}

function engagementTotal(
  state: CompetitionState,
  sheet: Scoresheet,
  entityId: string,
): number {
  if (state.rulesProfile?.units.kind !== "fixedCells") return 0;
  const component = state.rulesProfile.components.find(
    (candidate) =>
      candidate.kind === "additiveGrid" && candidate.runId === "run2",
  );
  if (component?.kind !== "additiveGrid") return 0;
  const raw =
    sheet.engagement.reduce((sum, { value }) => sum + value, 0) +
    sheet.connections.reduce(
      (sum, { value }) => sum + (typeof value === "number" ? value : 0),
      0,
    );
  const maximum =
    state.rulesProfile.units.cells.length *
      component.criteria.reduce((sum, { max }) => sum + max, 0) +
    (state.declaredConnections[entityId]?.length ?? 0) * 2;
  return maximum > 0 ? (raw / maximum) * component.weight : 0;
}

function effectiveSheet(
  state: CompetitionState,
  slotId: string,
  passageId: string,
  outbox: Array<{ cmdId: string; cmd: Command }>,
): Scoresheet {
  const sheet = structuredClone(
    state.scoresheets.find(
      (candidate) =>
        candidate.judgeSlotId === slotId && candidate.passageId === passageId,
    ) ?? emptySheet(slotId, passageId),
  );
  for (const { cmdId, cmd } of outbox) {
    if (!("passageId" in cmd) || cmd.passageId !== passageId) continue;
    if (cmd.kind === "SUBMIT_DEDUCTION") {
      const component = state.rulesProfile?.components.find(
        (candidate) => candidate.kind === "subtractive",
      );
      const value =
        component?.kind === "subtractive"
          ? (component.deductions.find(({ id }) => id === cmd.criterionId)
              ?.value ?? 0)
          : 0;
      sheet.deductions.push({
        id: `pending-${cmdId}`,
        cellId: cmd.cellId,
        passIndex: cmd.passIndex,
        criterionId: cmd.criterionId,
        value,
        atMs: Date.now(),
      });
    } else if (cmd.kind === "REMOVE_DEDUCTION") {
      sheet.deductions = sheet.deductions.filter(
        ({ id }) => id !== cmd.deductionId,
      );
    } else if (cmd.kind === "UNDO_LAST_DEDUCTION") {
      sheet.deductions.pop();
    } else if (
      cmd.kind === "MARK_PASS_MISSED" ||
      cmd.kind === "UNMARK_PASS_MISSED"
    ) {
      sheet.missedPasses = sheet.missedPasses.filter(
        ({ cellId, passIndex }) =>
          cellId !== cmd.cellId || passIndex !== cmd.passIndex,
      );
      if (cmd.kind === "MARK_PASS_MISSED")
        sheet.missedPasses.push({
          cellId: cmd.cellId,
          passIndex: cmd.passIndex,
        });
    } else if (cmd.kind === "SET_ENGAGEMENT_SCORE") {
      sheet.engagement = sheet.engagement.filter(
        ({ cellId, criterionId }) =>
          cellId !== cmd.cellId || criterionId !== cmd.criterionId,
      );
      sheet.engagement.push({
        cellId: cmd.cellId,
        criterionId: cmd.criterionId,
        value: cmd.value,
      });
    } else if (cmd.kind === "SET_CONNECTION_SCORE") {
      sheet.connections = sheet.connections.filter(
        ({ cellId }) => cellId !== cmd.cellId,
      );
      sheet.connections.push({ cellId: cmd.cellId, value: cmd.value });
    } else if (cmd.kind === "SET_PHRASE_SCORE") {
      sheet.phraseScores = sheet.phraseScores.filter(
        ({ phraseIndex, criterionId }) =>
          phraseIndex !== cmd.phraseIndex || criterionId !== cmd.criterionId,
      );
      sheet.phraseScores.push({
        phraseIndex: cmd.phraseIndex,
        criterionId: cmd.criterionId,
        value: cmd.value,
      });
    } else if (cmd.kind === "SET_ARTISTIC_SCORE") {
      sheet.artistic = sheet.artistic.filter(
        ({ criterionId }) => criterionId !== cmd.criterionId,
      );
      sheet.artistic.push({ criterionId: cmd.criterionId, value: cmd.value });
    } else if (
      cmd.kind === "MARK_PHRASE_MISSED" ||
      cmd.kind === "UNMARK_PHRASE_MISSED"
    ) {
      sheet.missedPhrases = sheet.missedPhrases.filter(
        (phraseIndex) => phraseIndex !== cmd.phraseIndex,
      );
      if (cmd.kind === "MARK_PHRASE_MISSED") {
        sheet.missedPhrases.push(cmd.phraseIndex);
        sheet.phraseScores = sheet.phraseScores.filter(
          ({ phraseIndex }) => phraseIndex !== cmd.phraseIndex,
        );
      }
    }
  }
  return sheet;
}

function ConnectionBanner(): React.JSX.Element {
  const connected = useTabletConnection(({ connected }) => connected);
  const count = useTabletConnection(({ outbox }) => outbox.length);
  const reconnected = useTabletConnection(({ reconnected }) => reconnected);
  return (
    <div
      className={`connection-banner ${connected ? "is-connected" : "is-offline"}`}
      role="status"
    >
      <span className="connection-dot" />
      {connected
        ? reconnected
          ? "Reconnecté"
          : "Connecté"
        : "Hors ligne — vos saisies sont conservées"}
      {count > 0 && <strong>{count} en attente</strong>}
    </div>
  );
}

function Pairing(): React.JSX.Element {
  const authenticated = useTabletConnection(
    ({ authenticated }) => authenticated,
  );
  const error = useTabletConnection(({ error }) => error);
  const errorCode = useTabletConnection(({ errorCode }) => errorCode);
  const role = useTabletConnection(({ role }) => role);
  const send = useTabletConnection(({ send }) => send);
  const slotId = useTabletConnection(({ slotId }) => slotId);
  const start = useTabletConnection(({ start }) => start);
  const state = useTabletConnection(({ state }) => state);
  const queryCode =
    new URLSearchParams(window.location.search).get("code") ?? "";
  const [code, setCode] = useState(queryCode);
  const [displayName, setDisplayName] = useState("");
  const [claiming, setClaiming] = useState<string | null>(null);

  useEffect(() => {
    start(queryCode || undefined);
  }, [queryCode, start]);

  if (authenticated && slotId) return <TabletSurface />;

  const slots = (state?.slots ?? []).filter(({ slotId: candidate }) =>
    role === "president"
      ? candidate === "president"
      : candidate.startsWith("judge-"),
  );
  const invalidCode = errorCode === "INVALID_ACCESS_CODE";
  return (
    <main className="pairing-shell">
      <div className="pairing-card">
        <p className="eyebrow">Kata · Chorégraphie</p>
        <h1>Rejoindre la compétition</h1>
        {!authenticated ? (
          <form
            className="pairing-form"
            onSubmit={(event) => {
              event.preventDefault();
              start(code);
            }}
          >
            <label>
              Code d’accès
              <input
                autoFocus
                className="access-code"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                required
              />
            </label>
            {invalidCode && (
              <p className="form-error">
                Le code saisi ne correspond pas. Demandez le code affiché sur
                l’écran de la table de marque.
              </p>
            )}
            {error && !invalidCode && <p className="form-error">{error}</p>}
            <button className="tablet-button primary" type="submit">
              Continuer
            </button>
            {role === "judge" && (
              <a
                href={`/president${code ? `?code=${encodeURIComponent(code)}` : ""}`}
              >
                Je suis le président du jury
              </a>
            )}
          </form>
        ) : (
          <div className="slot-step">
            <label>
              Votre prénom (facultatif)
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </label>
            <div className="slot-grid">
              {slots.map((slot) => {
                const occupiedOnline = slot.claimed && slot.connected;
                return (
                  <button
                    className="slot-button"
                    disabled={occupiedOnline || claiming !== null}
                    key={slot.slotId}
                    onClick={() => {
                      const force = slot.claimed && !slot.connected;
                      if (
                        force &&
                        !window.confirm(
                          "L’ancienne tablette sera déconnectée. Reprendre ce slot ?",
                        )
                      )
                        return;
                      setClaiming(slot.slotId);
                      void send({
                        kind: "CLAIM_SLOT",
                        slotId: slot.slotId,
                        displayName,
                        ...(force ? { force: true } : {}),
                      })
                        .catch(() => undefined)
                        .finally(() => setClaiming(null));
                    }}
                  >
                    <strong>
                      {slot.slotId === "president"
                        ? "Président"
                        : `Juge ${slot.slotId.split("-")[1]}`}
                    </strong>
                    <span>
                      {occupiedOnline
                        ? "Occupé"
                        : slot.claimed
                          ? "Occupé — hors ligne · Reprendre ce slot"
                          : claiming === slot.slotId
                            ? "Attribution…"
                            : "Disponible"}
                    </span>
                  </button>
                );
              })}
            </div>
            {error && <p className="form-error">{error}</p>}
          </div>
        )}
      </div>
    </main>
  );
}

function TabletHeader({ onList }: { onList?: () => void }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const slotId = useTabletConnection(({ slotId }) => slotId);
  const state = useTabletConnection(({ state }) => state);
  const slot = state?.slots.find((candidate) => candidate.slotId === slotId);
  const identity =
    slotId === "president"
      ? "Président"
      : `Juge ${slotId?.split("-")[1] ?? ""}`;
  return (
    <>
      <header className="tablet-header">
        <button className="menu-button" onClick={() => setOpen(true)}>
          ☰ Menu
        </button>
        <span>
          {identity}
          {slot?.displayName && slot.displayName !== slotId
            ? ` — ${slot.displayName}`
            : ""}
        </span>
      </header>
      {open && (
        <div className="menu-backdrop" onClick={() => setOpen(false)}>
          <aside
            className="tablet-menu"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="menu-close" onClick={() => setOpen(false)}>
              ×
            </button>
            <h2>{identity}</h2>
            {slot?.displayName && <p>{slot.displayName}</p>}
            {onList && (
              <button
                className="tablet-button"
                onClick={() => {
                  onList();
                  setOpen(false);
                }}
              >
                Liste des passages
              </button>
            )}
            <ConnectionBanner />
            <p className="menu-help">
              En cas de difficulté, rapprochez-vous de la table de marque.
            </p>
          </aside>
        </div>
      )}
    </>
  );
}

function TabletSurface(): React.JSX.Element {
  const role = useTabletConnection(({ role }) => role);
  return role === "president" ? <PresidentApp /> : <JudgeApp />;
}

function JudgeApp(): React.JSX.Element {
  const state = useTabletConnection(({ state }) => state);
  const [view, setView] = useState<JudgeView>("list");
  const [run, setRun] = useState<"run1" | "run2">("run1");
  const [passageId, setPassageId] = useState<string | null>(null);
  const [entryPosition, setEntryPosition] = useState(0);
  const [choreoPart, setChoreoPart] = useState<"n1" | "n2">("n1");
  if (!state)
    return (
      <div className="tablet-loading">
        <ConnectionBanner />
        Aucune compétition chargée.
      </div>
    );
  const passage = state.passages.find(({ id }) => id === passageId) ?? null;
  const goList = (): void => {
    setView("list");
    setPassageId(null);
  };
  const openPassage = (selected: Passage): void => {
    setRun(selected.run);
    setPassageId(selected.id);
    setEntryPosition(0);
    setChoreoPart("n1");
    setView("entry");
  };
  return (
    <div
      className={`tablet-app ${state.info.mode === "choreo" ? (choreoPart === "n1" ? "run1" : "run2") : run}`}
    >
      <ConnectionBanner />
      <TabletHeader onList={goList} />
      {view === "list" || !passage ? (
        <PassageList run={run} setRun={setRun} openPassage={openPassage} />
      ) : view === "summary" ? (
        state.info.mode === "choreo" ? (
          <ChoreoSummary
            passage={passage}
            onBack={() => setView("entry")}
            onEditArtistic={() => {
              setChoreoPart("n2");
              setView("entry");
            }}
            onEditPhrase={(position) => {
              setChoreoPart("n1");
              setEntryPosition(position);
              setView("entry");
            }}
          />
        ) : (
          <JudgeSummary
            passage={passage}
            onBack={() => setView("entry")}
            onEdit={(position) => {
              setEntryPosition(position);
              setView("entry");
            }}
          />
        )
      ) : state.info.mode === "choreo" ? (
        choreoPart === "n1" ? (
          <ChoreoPhraseEntry
            initialPhraseIndex={entryPosition}
            passage={passage}
            onArtistic={() => setChoreoPart("n2")}
            onPhraseChange={setEntryPosition}
          />
        ) : (
          <ChoreoArtisticEntry
            passage={passage}
            onPhrases={() => setChoreoPart("n1")}
            onSummary={() => setView("summary")}
          />
        )
      ) : passage.run === "run1" ? (
        <RunOneEntry
          initialPosition={entryPosition}
          passage={passage}
          onPositionChange={setEntryPosition}
          onSummary={() => setView("summary")}
        />
      ) : (
        <RunTwoEntry
          initialCellIndex={entryPosition}
          passage={passage}
          onCellChange={setEntryPosition}
          onSummary={() => setView("summary")}
        />
      )}
      {state.info.mode === "choreo" &&
        !(view === "entry" && passage?.status === "running") && <VoteModal />}
    </div>
  );
}

function PassageList({
  openPassage,
  run,
  setRun,
}: {
  openPassage: (passage: Passage) => void;
  run: "run1" | "run2";
  setRun: (run: "run1" | "run2") => void;
}): React.JSX.Element {
  const state = useTabletConnection(({ state }) => state)!;
  const slotId = useTabletConnection(({ slotId }) => slotId)!;
  const outbox = useTabletConnection(({ outbox }) => outbox);
  const touchStart = useRef<number | null>(null);
  const passages = state.passages
    .filter((passage) => passage.run === run)
    .sort((a, b) => a.order - b.order);
  const current =
    passages.find(
      ({ status }) => status === "running" || status === "paused",
    ) ??
    passages.find(
      (passage) =>
        passage.status === "done" &&
        effectiveSheet(state, slotId, passage.id, outbox).status !==
          "validated",
    );
  return (
    <main
      className="passage-list tablet-content"
      onTouchStart={(event) => {
        touchStart.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        if (touchStart.current === null) return;
        const delta =
          (event.changedTouches[0]?.clientX ?? touchStart.current) -
          touchStart.current;
        if (Math.abs(delta) > 60 && state.info.mode === "kata")
          setRun(delta < 0 ? "run2" : "run1");
        touchStart.current = null;
      }}
    >
      {state.info.mode === "kata" && (
        <div className="run-switch" role="tablist">
          <button aria-selected={run === "run1"} onClick={() => setRun("run1")}>
            1er passage
          </button>
          <button aria-selected={run === "run2"} onClick={() => setRun("run2")}>
            2e passage
          </button>
        </div>
      )}
      <h1>
        {state.info.mode === "choreo"
          ? "Combat chorégraphié"
          : run === "run1"
            ? "Note technique"
            : "Note d’engagement"}
      </h1>
      {passages.length === 0 ? (
        <div className="empty-tablet">
          <h2>La compétition n’a pas encore de participants</h2>
        </div>
      ) : (
        <ol className="passage-rows">
          {passages.map((passage) => {
            const sheet = effectiveSheet(state, slotId, passage.id, outbox);
            const technicalSheet = effectiveSheet(
              state,
              slotId,
              `p-run1-${passage.entityId}`,
              outbox,
            );
            const engagementSheet = effectiveSheet(
              state,
              slotId,
              `p-run2-${passage.entityId}`,
              outbox,
            );
            const isCurrent =
              passage.status === "running" || passage.status === "paused";
            return (
              <li className={isCurrent ? "is-current" : ""} key={passage.id}>
                <button
                  disabled={
                    passage.status === "pending" || sheet.status === "validated"
                  }
                  onClick={() => openPassage(passage)}
                >
                  <span className="passage-order">{passage.order + 1}</span>
                  <strong>{entityName(state, passage.entityId)}</strong>
                  {state.info.mode === "kata" ? (
                    <span className="passage-own-scores">
                      <small>
                        Technique{" "}
                        {technicalSheet.deductions.length +
                          technicalSheet.missedPasses.length >
                          0 || technicalSheet.status === "validated"
                          ? technicalTotal(
                              state,
                              technicalSheet,
                            ).toLocaleString("fr-FR", {
                              maximumFractionDigits: 3,
                            })
                          : "—"}
                      </small>
                      <small>
                        Engagement{" "}
                        {engagementSheet.engagement.length +
                          engagementSheet.connections.length >
                          0 || engagementSheet.status === "validated"
                          ? engagementTotal(
                              state,
                              engagementSheet,
                              passage.entityId,
                            ).toLocaleString("fr-FR", {
                              maximumFractionDigits: 3,
                            })
                          : "—"}
                      </small>
                      <em>
                        {sheet.status === "validated"
                          ? "Validée"
                          : sheet.deductions.length + sheet.engagement.length >
                              0
                            ? "Brouillon"
                            : "—"}
                      </em>
                    </span>
                  ) : (
                    <span className="passage-own-scores">
                      <small>Note technique + artistique</small>
                      <em>
                        {sheet.status === "validated"
                          ? "Validée"
                          : sheet.phraseScores.length + sheet.artistic.length >
                              0
                            ? "Brouillon"
                            : "—"}
                      </em>
                    </span>
                  )}
                  {isCurrent && (
                    <span
                      className="current-dot"
                      aria-label="Passage en cours"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <button
        className="tablet-button primary full"
        disabled={!current}
        onClick={() => current && openPassage(current)}
      >
        Lancer la saisie
      </button>
      {!current && (
        <p className="button-reason">
          En attente du lancement par la table de marque
        </p>
      )}
    </main>
  );
}

function ChoreoPhraseEntry({
  initialPhraseIndex,
  onArtistic,
  onPhraseChange,
  passage,
}: {
  initialPhraseIndex: number;
  onArtistic: () => void;
  onPhraseChange: (index: number) => void;
  passage: Passage;
}): React.JSX.Element {
  const state = useTabletConnection(({ state }) => state)!;
  const outbox = useTabletConnection(({ outbox }) => outbox);
  const slotId = useTabletConnection(({ slotId }) => slotId)!;
  const send = useTabletConnection(({ send }) => send);
  const [confirmMissed, setConfirmMissed] = useState(false);
  const project = state.choreoProjects[passage.entityId];
  const component = state.rulesProfile?.components.find(
    (candidate) => candidate.kind === "perUnitGrid",
  );
  const currentIndex =
    state.conduct.currentPhraseIndex ??
    Math.max(0, (project?.phrases.length ?? 1) - 1);
  const [phraseIndex, setPhraseIndexState] = useState(
    Math.min(initialPhraseIndex, currentIndex),
  );
  const setPhraseIndex = (index: number): void => {
    setPhraseIndexState(index);
    onPhraseChange(index);
  };
  const phrase = project?.phrases[phraseIndex];
  const sheet = effectiveSheet(state, slotId, passage.id, outbox);
  if (
    !project ||
    !phrase ||
    component?.kind !== "perUnitGrid" ||
    state.rulesProfile?.units.kind !== "declaredPhrases"
  )
    return <main className="tablet-content">Règlement incomplet.</main>;
  const phraseClass = state.rulesProfile.units.classes.find(
    ({ id }) => id === phrase.classification,
  );
  const missed = sheet.missedPhrases.includes(phraseIndex);
  const missingPhrases = project.phrases.filter(
    (candidate) =>
      !sheet.missedPhrases.includes(candidate.index) &&
      component.criteria.some(
        (criterion) =>
          !sheet.phraseScores.some(
            (entry) =>
              entry.phraseIndex === candidate.index &&
              entry.criterionId === criterion.id,
          ),
      ),
  ).length;
  const openVote = state.votes.find(({ status }) => status === "open");
  return (
    <main className="tablet-content choreo-entry">
      <div className="entry-heading">
        <div>
          <h1>{entityName(state, passage.entityId)}</h1>
          <p>
            Phrase {phraseIndex + 1} / {project.phrases.length}
          </p>
        </div>
        <strong className="phrase-class">
          {phraseClass?.label ?? phrase.classification} · ×
          {phraseClass?.weight.toLocaleString("fr-FR")}
        </strong>
      </div>
      <div className="choreo-status-row">
        <span>
          {missingPhrases} phrase{missingPhrases > 1 ? "s" : ""} sans note
        </span>
        {phraseIndex < currentIndex && (
          <strong>Phrase {currentIndex + 1} en cours</strong>
        )}
        {openVote && <strong>Vote en cours</strong>}
      </div>
      <div className="choreo-scales">
        {component.criteria.map((criterion) => {
          const selected = sheet.phraseScores.find(
            (entry) =>
              entry.phraseIndex === phraseIndex &&
              entry.criterionId === criterion.id,
          )?.value;
          const levels =
            criterion.input.kind === "levels" ? criterion.input.levels : [];
          return (
            <section className="choreo-scale" key={criterion.id}>
              <div>
                <strong>{criterion.label.split(" (")[0]}</strong>
                <span>/ {criterion.max}</span>
              </div>
              <div>
                {levels.map((level) => (
                  <button
                    aria-label={`${criterion.label.split(" (")[0]} ${level.label} ${level.value}`}
                    aria-pressed={selected === level.value}
                    disabled={missed || sheet.status === "validated"}
                    key={level.value}
                    onClick={() =>
                      void send({
                        kind: "SET_PHRASE_SCORE",
                        passageId: passage.id,
                        phraseIndex,
                        criterionId: criterion.id,
                        value: level.value,
                      })
                    }
                  >
                    <small>{level.label}</small>
                    <strong>{level.value}</strong>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <button
        className={`tablet-button missed-phrase ${missed ? "is-missed" : ""}`}
        disabled={sheet.status === "validated"}
        onClick={() => {
          if (missed) {
            void send({
              kind: "UNMARK_PHRASE_MISSED",
              passageId: passage.id,
              phraseIndex,
            });
          } else if (confirmMissed) {
            setConfirmMissed(false);
            void send({
              kind: "MARK_PHRASE_MISSED",
              passageId: passage.id,
              phraseIndex,
            });
          } else {
            setConfirmMissed(true);
            window.setTimeout(() => setConfirmMissed(false), 3_000);
          }
        }}
      >
        {missed
          ? "Phrase non réalisée — annuler"
          : confirmMissed
            ? "Confirmer : phrase non réalisée"
            : "Phrase non réalisée = 0"}
      </button>
      <div className="entry-navigation">
        <button
          disabled={phraseIndex === 0}
          onClick={() => setPhraseIndex(phraseIndex - 1)}
        >
          ‹ Phrase précédente
        </button>
        <button
          disabled={
            phraseIndex >= project.phrases.length - 1 ||
            (passage.status === "running" && phraseIndex >= currentIndex)
          }
          onClick={() => setPhraseIndex(phraseIndex + 1)}
        >
          Phrase suivante ›
        </button>
      </div>
      {passage.status === "done" && (
        <button className="tablet-button primary full" onClick={onArtistic}>
          Note artistique
        </button>
      )}
    </main>
  );
}

function ChoreoArtisticEntry({
  onPhrases,
  onSummary,
  passage,
}: {
  onPhrases: () => void;
  onSummary: () => void;
  passage: Passage;
}): React.JSX.Element {
  const state = useTabletConnection(({ state }) => state)!;
  const outbox = useTabletConnection(({ outbox }) => outbox);
  const slotId = useTabletConnection(({ slotId }) => slotId)!;
  const send = useTabletConnection(({ send }) => send);
  const sheet = effectiveSheet(state, slotId, passage.id, outbox);
  const component = state.rulesProfile?.components.find(
    (candidate) =>
      candidate.kind === "additiveGrid" && candidate.per === "performance",
  );
  if (component?.kind !== "additiveGrid")
    return <main className="tablet-content">Règlement incomplet.</main>;
  const total = sheet.artistic.reduce((sum, { value }) => sum + value, 0);
  return (
    <main className="tablet-content choreo-artistic">
      <div className="entry-heading">
        <div>
          <h1>{entityName(state, passage.entityId)}</h1>
          <p>Note artistique</p>
        </div>
        <strong>N2 {total.toLocaleString("fr-FR")} / 10</strong>
      </div>
      <div className="artistic-scales">
        {component.criteria.map((criterion) => {
          const selected = sheet.artistic.find(
            ({ criterionId }) => criterionId === criterion.id,
          )?.value;
          const minimum =
            criterion.input.kind === "levels" ? 0 : criterion.input.min;
          const step =
            criterion.input.kind === "step" ? criterion.input.stepValue : 1;
          const values = Array.from(
            { length: Math.round((criterion.max - minimum) / step) + 1 },
            (_, index) => minimum + index * step,
          );
          return (
            <section className="artistic-scale" key={criterion.id}>
              <strong>{criterion.label}</strong>
              <div>
                {values.map((value) => (
                  <button
                    aria-pressed={selected === value}
                    disabled={sheet.status === "validated"}
                    key={value}
                    onClick={() =>
                      void send({
                        kind: "SET_ARTISTIC_SCORE",
                        passageId: passage.id,
                        criterionId: criterion.id,
                        value,
                      })
                    }
                  >
                    {value.toLocaleString("fr-FR")}
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <div className="entry-navigation">
        <button onClick={onPhrases}>‹ Notes techniques</button>
        <button className="primary-inline" onClick={onSummary}>
          Récapitulatif
        </button>
      </div>
    </main>
  );
}

function choreoMissingReason(
  state: CompetitionState,
  passage: Passage,
  sheet: Scoresheet,
): string | null {
  const project = state.choreoProjects[passage.entityId];
  const technical = state.rulesProfile?.components.find(
    (candidate) => candidate.kind === "perUnitGrid",
  );
  const artistic = state.rulesProfile?.components.find(
    (candidate) =>
      candidate.kind === "additiveGrid" && candidate.per === "performance",
  );
  if (
    !project ||
    technical?.kind !== "perUnitGrid" ||
    artistic?.kind !== "additiveGrid"
  )
    return "Règlement incomplet";
  const missingPhrases = project.phrases.filter(
    (phrase) =>
      !sheet.missedPhrases.includes(phrase.index) &&
      technical.criteria.some(
        (criterion) =>
          !sheet.phraseScores.some(
            (entry) =>
              entry.phraseIndex === phrase.index &&
              entry.criterionId === criterion.id,
          ),
      ),
  ).length;
  if (missingPhrases)
    return `${missingPhrases} phrase${missingPhrases > 1 ? "s" : ""} sans note`;
  const missingArtistic = artistic.criteria.filter(
    (criterion) =>
      !sheet.artistic.some(({ criterionId }) => criterionId === criterion.id),
  ).length;
  if (missingArtistic)
    return `${missingArtistic} critère${missingArtistic > 1 ? "s" : ""} artistique${missingArtistic > 1 ? "s" : ""} non renseigné${missingArtistic > 1 ? "s" : ""}`;
  return passage.status === "done" ? null : "Le passage n’est pas terminé";
}

function ChoreoSummary({
  onBack,
  onEditArtistic,
  onEditPhrase,
  passage,
}: {
  onBack: () => void;
  onEditArtistic: () => void;
  onEditPhrase: (index: number) => void;
  passage: Passage;
}): React.JSX.Element {
  const state = useTabletConnection(({ state }) => state)!;
  const slotId = useTabletConnection(({ slotId }) => slotId)!;
  const outbox = useTabletConnection(({ outbox }) => outbox);
  const send = useTabletConnection(({ send }) => send);
  const sheet = effectiveSheet(state, slotId, passage.id, outbox);
  const reason = choreoMissingReason(state, passage, sheet);
  const project = state.choreoProjects[passage.entityId]!;
  const technical = state.rulesProfile?.components.find(
    (candidate) => candidate.kind === "perUnitGrid",
  );
  const artisticTotal = sheet.artistic.reduce(
    (sum, { value }) => sum + value,
    0,
  );
  return (
    <main className="tablet-content summary">
      <h1>Récapitulatif</h1>
      <h2>{entityName(state, passage.entityId)} · Chorégraphie</h2>
      <div className="summary-table">
        {project.phrases.map((phrase) => {
          const values = sheet.phraseScores.filter(
            ({ phraseIndex }) => phraseIndex === phrase.index,
          );
          const missing =
            !sheet.missedPhrases.includes(phrase.index) &&
            technical?.kind === "perUnitGrid" &&
            values.length < technical.criteria.length;
          return (
            <button
              className={missing ? "has-missing" : ""}
              key={phrase.index}
              onClick={() => onEditPhrase(phrase.index)}
            >
              <strong>Phrase {phrase.index + 1}</strong>
              <span>
                {sheet.missedPhrases.includes(phrase.index)
                  ? "Non réalisée · 0"
                  : missing
                    ? "Valeurs manquantes"
                    : values
                        .reduce((sum, { value }) => sum + value, 0)
                        .toLocaleString("fr-FR")}
              </span>
            </button>
          );
        })}
        <button onClick={onEditArtistic}>
          <strong>Note artistique</strong>
          <span>
            {sheet.artistic.length}/5 critères ·{" "}
            {artisticTotal.toLocaleString("fr-FR")} / 10
          </span>
        </button>
      </div>
      {sheet.status === "validated" ? (
        <div className="validated-banner">
          Notes validées — adressez-vous à la table pour toute correction.
        </div>
      ) : (
        <>
          <button
            className="tablet-button primary full"
            disabled={reason !== null}
            onClick={() =>
              void send({ kind: "VALIDATE_SCORESHEET", passageId: passage.id })
            }
          >
            Valider mes notes
          </button>
          {reason && <p className="button-reason">{reason}</p>}
        </>
      )}
      <button className="tablet-button" onClick={onBack}>
        Corriger mes saisies
      </button>
    </main>
  );
}

function VoteModal(): React.JSX.Element {
  const state = useTabletConnection(({ state }) => state)!;
  const slotId = useTabletConnection(({ slotId }) => slotId)!;
  const send = useTabletConnection(({ send }) => send);
  const vote = state.votes.find(
    ({ status, electorate }) =>
      status === "open" && electorate.includes(slotId),
  );
  if (!vote) return <></>;
  const selected = vote.ballots[slotId];
  const label =
    vote.subject.kind === "greenCard"
      ? "Carton vert : +0,5 — prise de risque"
      : (() => {
          const proposalId =
            vote.subject.kind === "penalty" ? vote.subject.proposalId : "";
          const proposal = state.penalties.find(({ id }) => id === proposalId);
          return (
            proposal?.customLabel ??
            state.rulesProfile?.cards.find(
              ({ id }) => id === proposal?.reasonCode,
            )?.label ??
            "Proposition de pénalité"
          );
        })();
  return (
    <div className="modal-backdrop vote-backdrop">
      <section className="vote-modal" role="dialog" aria-modal="true">
        <p className="eyebrow">Vote du jury</p>
        <h2>{label}</h2>
        <p>
          {Object.keys(vote.ballots).length}/{vote.electorate.length} ont voté
        </p>
        <div className="vote-choices">
          {(
            [
              ["for", "Pour"],
              ["against", "Contre"],
              ["abstain", "S’abstenir"],
            ] as const
          ).map(([choice, text]) => (
            <button
              aria-pressed={selected === choice}
              className="tablet-button"
              key={choice}
              onClick={() =>
                void send({ kind: "CAST_VOTE", voteId: vote.id, choice })
              }
            >
              {text}
            </button>
          ))}
        </div>
        <small>L’abstention compte contre l’adoption.</small>
        {selected && (
          <strong>
            Vote transmis — vous pouvez le modifier tant que le vote est ouvert
          </strong>
        )}
      </section>
    </div>
  );
}

function RunOneEntry({
  initialPosition,
  onPositionChange,
  passage,
  onSummary,
}: {
  initialPosition: number;
  onPositionChange: (position: number) => void;
  passage: Passage;
  onSummary: () => void;
}): React.JSX.Element {
  const state = useTabletConnection(({ state }) => state)!;
  const outbox = useTabletConnection(({ outbox }) => outbox);
  const slotId = useTabletConnection(({ slotId }) => slotId)!;
  const send = useTabletConnection(({ send }) => send);
  const [position, setPositionState] = useState(initialPosition);
  const setPosition = (next: number): void => {
    setPositionState(next);
    onPositionChange(next);
  };
  const [confirmMissed, setConfirmMissed] = useState(false);
  const profile = state.rulesProfile!;
  const cells =
    profile.units.kind === "fixedCells"
      ? (
          state.cellOrders[passage.entityId] ??
          profile.units.cells.map(({ id }) => id)
        )
          .map((id) =>
            profile.units.kind === "fixedCells"
              ? profile.units.cells.find((cell) => cell.id === id)!
              : null,
          )
          .filter(Boolean)
      : [];
  const steps = cells.flatMap((cell) =>
    Array.from({ length: cell!.passCount }, (_, passIndex) => ({
      cell: cell!,
      passIndex,
    })),
  );
  const current = steps[Math.min(position, Math.max(0, steps.length - 1))];
  const sheet = effectiveSheet(state, slotId, passage.id, outbox);
  const component = profile.components.find(
    (candidate) => candidate.kind === "subtractive",
  );
  if (!current || component?.kind !== "subtractive")
    return <main className="tablet-content">Règlement incomplet.</main>;
  const deductions = sheet.deductions.filter(
    ({ cellId, passIndex }) =>
      cellId === current.cell.id && passIndex === current.passIndex,
  );
  const missed = sheet.missedPasses.some(
    ({ cellId, passIndex }) =>
      cellId === current.cell.id && passIndex === current.passIndex,
  );
  const cellMax =
    profile.units.kind === "fixedCells" &&
    profile.units.cellValuePolicy.kind === "equalShare"
      ? profile.units.cellValuePolicy.totalPoints / profile.units.cells.length
      : (current.cell.value ?? 0);
  const passMax = cellMax / current.cell.passCount;
  const cellDeduction = sheet.deductions
    .filter(({ cellId }) => cellId === current.cell.id)
    .reduce((sum, { value }) => sum + value, 0);
  const missedValue =
    sheet.missedPasses.filter(({ cellId }) => cellId === current.cell.id)
      .length * passMax;
  const cellTotal = Math.max(0, cellMax + cellDeduction - missedValue);
  return (
    <main className="tablet-content score-entry">
      <div className="entry-heading">
        <div>
          <h1>{entityName(state, passage.entityId)}</h1>
          <p>{current.cell.label}</p>
        </div>
        <strong>
          Passe N° {current.passIndex + 1} / {current.cell.passCount}
        </strong>
      </div>
      <div className="deduction-layout">
        <div className="deduction-grid">
          {component.deductions
            .sort((a, b) => a.rank - b.rank)
            .map((criterion) => {
              const count = deductions.filter(
                ({ criterionId }) => criterionId === criterion.id,
              ).length;
              return (
                <button
                  className="deduction-button"
                  disabled={sheet.status === "validated"}
                  key={criterion.id}
                  onClick={() =>
                    void send({
                      kind: "SUBMIT_DEDUCTION",
                      passageId: passage.id,
                      cellId: current.cell.id,
                      passIndex: current.passIndex,
                      criterionId: criterion.id,
                    })
                  }
                >
                  <span>
                    {deductionShortLabels[criterion.id] ?? criterion.label}
                  </span>
                  <strong>{criterion.value.toLocaleString("fr-FR")}</strong>
                  {count > 0 && <em>×{count}</em>}
                </button>
              );
            })}
          <button
            className={`missed-button ${missed ? "is-missed" : ""}`}
            disabled={sheet.status === "validated"}
            onClick={() => {
              if (missed) {
                void send({
                  kind: "UNMARK_PASS_MISSED",
                  passageId: passage.id,
                  cellId: current.cell.id,
                  passIndex: current.passIndex,
                });
                return;
              }
              if (!confirmMissed) {
                setConfirmMissed(true);
                window.setTimeout(() => setConfirmMissed(false), 3_000);
                return;
              }
              setConfirmMissed(false);
              void send({
                kind: "MARK_PASS_MISSED",
                passageId: passage.id,
                cellId: current.cell.id,
                passIndex: current.passIndex,
              });
            }}
          >
            {missed
              ? "Passe oubliée — annuler"
              : confirmMissed
                ? "Confirmer : passe oubliée"
                : "Passe oubliée = 0"}
          </button>
        </div>
        <aside className="entry-actions">
          <button
            className="tablet-button primary"
            onClick={() =>
              position < steps.length - 1
                ? setPosition(position + 1)
                : onSummary()
            }
          >
            {position < steps.length - 1 ? "Passe suivante" : "Récapitulatif"}
          </button>
          <p>
            Cumul passe{" "}
            <strong>
              {Math.max(
                0,
                passMax + deductions.reduce((sum, { value }) => sum + value, 0),
              ).toLocaleString("fr-FR")}
            </strong>
          </p>
          <p>
            Cumul cellule{" "}
            <strong>
              {cellTotal.toLocaleString("fr-FR")}
              {cellTotal === 0 ? " (plancher atteint)" : ""}
            </strong>
          </p>
        </aside>
      </div>
      <div className="deduction-log">
        <h2>Retraits de cette passe</h2>
        {deductions.length === 0 ? (
          <p>Aucun retrait — passe parfaite</p>
        ) : (
          deductions.map((deduction) => (
            <button
              key={deduction.id}
              disabled={
                sheet.status === "validated" ||
                deduction.id.startsWith("pending-")
              }
              onClick={() =>
                void send({
                  kind: "REMOVE_DEDUCTION",
                  passageId: passage.id,
                  deductionId: deduction.id,
                })
              }
            >
              {deductionShortLabels[deduction.criterionId]}{" "}
              {deduction.value.toLocaleString("fr-FR")} <span>×</span>
            </button>
          ))
        )}
        <button
          className="undo-button"
          disabled={
            sheet.status === "validated" || sheet.deductions.length === 0
          }
          onClick={() =>
            void send({ kind: "UNDO_LAST_DEDUCTION", passageId: passage.id })
          }
        >
          Annuler le dernier retrait
        </button>
      </div>
      <div className="entry-navigation">
        <button
          disabled={position === 0}
          onClick={() => setPosition(position - 1)}
        >
          ‹ Passe précédente
        </button>
        <button onClick={onSummary}>Récapitulatif</button>
      </div>
      <LocalCardSignals passageId={passage.id} />
    </main>
  );
}

function signalKey(slotId: string, passageId: string): string {
  return `kcsl:signals:${slotId}:${passageId}`;
}

function LocalCardSignals({
  passageId,
  compact = false,
}: {
  passageId: string;
  compact?: boolean;
}): React.JSX.Element {
  const slotId = useTabletConnection(({ slotId }) => slotId)!;
  const [signals, setSignals] = useState<string[]>(
    () =>
      JSON.parse(
        localStorage.getItem(signalKey(slotId, passageId)) ?? "[]",
      ) as string[],
  );
  const [confirm, setConfirm] = useState<string | null>(null);
  const update = (next: string[]): void => {
    setSignals(next);
    localStorage.setItem(signalKey(slotId, passageId), JSON.stringify(next));
  };
  if (compact)
    return signals.length > 0 ? (
      <div className="signal-reminder">
        Vous avez signalé :{" "}
        {signals.map((signal) => (
          <button
            key={signal}
            onClick={() => update(signals.filter((item) => item !== signal))}
          >
            carton {signal} — Signalé ×
          </button>
        ))}
        <p>Pensez à le dire à la table.</p>
      </div>
    ) : (
      <></>
    );
  return (
    <div className="local-card-bar">
      {["jaune", "rouge", "noir"].map((color) => (
        <button
          className={`local-card ${color}`}
          key={color}
          onClick={() => {
            if (signals.includes(color)) {
              update(signals.filter((item) => item !== color));
              return;
            }
            if (confirm !== color) {
              setConfirm(color);
              window.setTimeout(() => setConfirm(null), 3_000);
              return;
            }
            setConfirm(null);
            update([...signals, color]);
          }}
        >
          Carton {color.toUpperCase()}{" "}
          {signals.includes(color)
            ? "· Signalé ×"
            : confirm === color
              ? "· Confirmer"
              : ""}
        </button>
      ))}
    </div>
  );
}

function RunTwoEntry({
  initialCellIndex,
  onCellChange,
  passage,
  onSummary,
}: {
  initialCellIndex: number;
  onCellChange: (index: number) => void;
  passage: Passage;
  onSummary: () => void;
}): React.JSX.Element {
  const state = useTabletConnection(({ state }) => state)!;
  const outbox = useTabletConnection(({ outbox }) => outbox);
  const slotId = useTabletConnection(({ slotId }) => slotId)!;
  const send = useTabletConnection(({ send }) => send);
  const [cellIndex, setCellIndexState] = useState(initialCellIndex);
  const setCellIndex = (next: number): void => {
    setCellIndexState(next);
    onCellChange(next);
  };
  const profile = state.rulesProfile!;
  const cells =
    profile.units.kind === "fixedCells"
      ? (
          state.cellOrders[passage.entityId] ??
          profile.units.cells.map(({ id }) => id)
        )
          .map((id) =>
            profile.units.kind === "fixedCells"
              ? profile.units.cells.find((cell) => cell.id === id)!
              : null,
          )
          .filter(Boolean)
      : [];
  const cell = cells[cellIndex];
  const component = profile.components.find(
    (candidate) =>
      candidate.kind === "additiveGrid" && candidate.runId === "run2",
  );
  const sheet = effectiveSheet(state, slotId, passage.id, outbox);
  if (!cell || component?.kind !== "additiveGrid")
    return <main className="tablet-content">Règlement incomplet.</main>;
  const declared = (state.declaredConnections[passage.entityId] ?? []).includes(
    cell.id,
  );
  const total =
    component.criteria.reduce(
      (sum, criterion) =>
        sum +
        (sheet.engagement.find(
          (entry) =>
            entry.cellId === cell.id && entry.criterionId === criterion.id,
        )?.value ?? 0),
      0,
    ) +
    (typeof sheet.connections.find((entry) => entry.cellId === cell.id)
      ?.value === "number"
      ? Number(
          sheet.connections.find((entry) => entry.cellId === cell.id)!.value,
        )
      : 0);
  return (
    <main className="tablet-content score-entry">
      <div className="entry-heading">
        <div>
          <h1>{entityName(state, passage.entityId)}</h1>
          <p>{cell.label}</p>
        </div>
        <strong>
          Total <span className="tabular">{total.toLocaleString("fr-FR")}</span>
        </strong>
      </div>
      <div className="score-scales">
        {component.criteria.map((criterion) => {
          const selected = sheet.engagement.find(
            (entry) =>
              entry.cellId === cell.id && entry.criterionId === criterion.id,
          )?.value;
          const minimum =
            criterion.input.kind === "levels"
              ? Math.min(...criterion.input.levels.map(({ value }) => value))
              : criterion.input.min;
          const step =
            criterion.input.kind === "step" ? criterion.input.stepValue : 1;
          const values = Array.from(
            { length: Math.round((criterion.max - minimum) / step) + 1 },
            (_, index) => minimum + index * step,
          );
          return (
            <div className="score-scale" key={criterion.id}>
              <div>
                <strong>{criterion.label}</strong>
                <span>
                  {selected === undefined ? "—" : selected} / {criterion.max}
                </span>
              </div>
              <div>
                {values.map((value) => (
                  <button
                    aria-pressed={selected === value}
                    disabled={sheet.status === "validated"}
                    key={value}
                    onClick={() =>
                      void send({
                        kind: "SET_ENGAGEMENT_SCORE",
                        passageId: passage.id,
                        cellId: cell.id,
                        criterionId: criterion.id,
                        value,
                      })
                    }
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        {declared && (
          <div className="score-scale connection-scale">
            <div>
              <strong>Connexion</strong>
              <span>
                {sheet.connections.find((entry) => entry.cellId === cell.id)
                  ?.value ?? "—"}
              </span>
            </div>
            <div>
              {[-1, "not-evaluated", 0, 1, 2].map((value) => {
                const selected = sheet.connections.find(
                  (entry) => entry.cellId === cell.id,
                )?.value;
                return (
                  <button
                    aria-pressed={selected === value}
                    disabled={sheet.status === "validated"}
                    key={String(value)}
                    onClick={() =>
                      void send({
                        kind: "SET_CONNECTION_SCORE",
                        passageId: passage.id,
                        cellId: cell.id,
                        value: value as number | "not-evaluated",
                      })
                    }
                  >
                    {value === "not-evaluated" ? "NE" : value}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <div className="entry-navigation">
        <button
          disabled={cellIndex === 0}
          onClick={() => setCellIndex(cellIndex - 1)}
        >
          ‹ Cellule précédente
        </button>
        {cellIndex < cells.length - 1 ? (
          <button
            className="primary-inline"
            onClick={() => setCellIndex(cellIndex + 1)}
          >
            Cellule suivante ›
          </button>
        ) : (
          <button className="primary-inline" onClick={onSummary}>
            Récapitulatif
          </button>
        )}
      </div>
    </main>
  );
}

function missingReason(
  state: CompetitionState,
  passage: Passage,
  sheet: Scoresheet,
): string | null {
  if (passage.run === "run1")
    return passage.status === "done" ? null : "Le passage n’est pas terminé";
  const component = state.rulesProfile?.components.find(
    (candidate) =>
      candidate.kind === "additiveGrid" && candidate.runId === "run2",
  );
  if (
    component?.kind !== "additiveGrid" ||
    state.rulesProfile?.units.kind !== "fixedCells"
  )
    return "Règlement incomplet";
  for (const cell of state.rulesProfile.units.cells) {
    const count = component.criteria.filter(
      (criterion) =>
        !sheet.engagement.some(
          (entry) =>
            entry.cellId === cell.id && entry.criterionId === criterion.id,
        ),
    ).length;
    if (count > 0)
      return `${count} critère${count > 1 ? "s" : ""} non renseigné${count > 1 ? "s" : ""} en ${cell.label.toLowerCase()}`;
  }
  const missingConnections = (
    state.declaredConnections[passage.entityId] ?? []
  ).filter(
    (cellId) => !sheet.connections.some((entry) => entry.cellId === cellId),
  );
  if (missingConnections.length)
    return `${missingConnections.length} connexion${missingConnections.length > 1 ? "s" : ""} non renseignée${missingConnections.length > 1 ? "s" : ""}`;
  return passage.status === "done" ? null : "Le passage n’est pas terminé";
}

function JudgeSummary({
  onEdit,
  passage,
  onBack,
}: {
  onEdit: (position: number) => void;
  passage: Passage;
  onBack: () => void;
}): React.JSX.Element {
  const state = useTabletConnection(({ state }) => state)!;
  const slotId = useTabletConnection(({ slotId }) => slotId)!;
  const outbox = useTabletConnection(({ outbox }) => outbox);
  const send = useTabletConnection(({ send }) => send);
  const error = useTabletConnection(({ error }) => error);
  const sheet = effectiveSheet(state, slotId, passage.id, outbox);
  const reason = missingReason(state, passage, sheet);
  const [transmitting, setTransmitting] = useState(false);
  return (
    <main className="tablet-content summary">
      <h1>Récapitulatif</h1>
      <h2>
        {entityName(state, passage.entityId)} ·{" "}
        {passage.run === "run1" ? "Technique" : "Engagement"}
      </h2>
      <LocalCardSignals passageId={passage.id} compact />
      {passage.run === "run1" ? (
        <RunOneSummary onEdit={onEdit} state={state} sheet={sheet} />
      ) : (
        <RunTwoSummary onEdit={onEdit} state={state} sheet={sheet} />
      )}
      {sheet.status === "validated" ? (
        <div className="validated-banner">
          Notes validées — adressez-vous à la table pour toute correction.
        </div>
      ) : (
        <>
          <button
            className="tablet-button primary full"
            disabled={reason !== null || transmitting}
            onClick={() => {
              setTransmitting(true);
              void send({ kind: "VALIDATE_SCORESHEET", passageId: passage.id })
                .catch(() => undefined)
                .finally(() => setTransmitting(false));
            }}
          >
            {transmitting ? "Transmission…" : "Valider mes notes"}
          </button>
          {reason && <p className="button-reason">{reason}</p>}
        </>
      )}
      {error && <p className="form-error">{error}</p>}
      <button className="tablet-button" onClick={onBack}>
        Corriger mes saisies
      </button>
    </main>
  );
}

function RunOneSummary({
  onEdit,
  state,
  sheet,
}: {
  onEdit: (position: number) => void;
  state: CompetitionState;
  sheet: Scoresheet;
}): React.JSX.Element {
  const component = state.rulesProfile?.components.find(
    (candidate) => candidate.kind === "subtractive",
  );
  const cells =
    state.rulesProfile?.units.kind === "fixedCells"
      ? state.rulesProfile.units.cells
      : [];
  const totalMax =
    state.rulesProfile?.units.kind === "fixedCells" &&
    state.rulesProfile.units.cellValuePolicy.kind === "equalShare"
      ? state.rulesProfile.units.cellValuePolicy.totalPoints
      : 0;
  const total = cells.reduce((sum, cell) => {
    const max = totalMax / cells.length;
    const pass = max / cell.passCount;
    const deductions = sheet.deductions
      .filter(({ cellId }) => cellId === cell.id)
      .reduce((value, deduction) => value + deduction.value, 0);
    return (
      sum +
      Math.max(
        0,
        max +
          deductions -
          sheet.missedPasses.filter(({ cellId }) => cellId === cell.id).length *
            pass,
      )
    );
  }, 0);
  return (
    <>
      <p className="summary-total">
        Total technique{" "}
        <strong>
          {total.toLocaleString("fr-FR", { maximumFractionDigits: 3 })}
        </strong>
      </p>
      <div className="summary-table">
        {cells.map((cell, cellIndex) => (
          <button
            key={cell.id}
            onClick={() =>
              onEdit(
                cells
                  .slice(0, cellIndex)
                  .reduce((total, previous) => total + previous.passCount, 0),
              )
            }
          >
            <strong>{cell.label}</strong>
            <span>
              {sheet.deductions
                .filter(({ cellId }) => cellId === cell.id)
                .map(
                  (deduction: Deduction) =>
                    deductionShortLabels[deduction.criterionId] ??
                    component?.label,
                )
                .join(" · ") || "Aucun retrait"}
            </span>
            <span>
              {
                sheet.missedPasses.filter(({ cellId }) => cellId === cell.id)
                  .length
              }{" "}
              passe oubliée
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

function RunTwoSummary({
  onEdit,
  state,
  sheet,
}: {
  onEdit: (position: number) => void;
  state: CompetitionState;
  sheet: Scoresheet;
}): React.JSX.Element {
  const component = state.rulesProfile?.components.find(
    (candidate) =>
      candidate.kind === "additiveGrid" && candidate.runId === "run2",
  );
  const cells =
    state.rulesProfile?.units.kind === "fixedCells"
      ? state.rulesProfile.units.cells
      : [];
  return (
    <div className="summary-table">
      {cells.map((cell, index) => {
        const missing =
          component?.kind === "additiveGrid"
            ? component.criteria.filter(
                (criterion) =>
                  !sheet.engagement.some(
                    (entry) =>
                      entry.cellId === cell.id &&
                      entry.criterionId === criterion.id,
                  ),
              ).length
            : 0;
        return (
          <button
            className={missing ? "has-missing" : ""}
            key={cell.id}
            onClick={() => onEdit(index)}
          >
            <strong>{cell.label}</strong>
            <span>
              {missing ? `${missing} valeur(s) manquante(s)` : "Complet"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function PresidentApp(): React.JSX.Element {
  const state = useTabletConnection(({ state }) => state);
  const send = useTabletConnection(({ send }) => send);
  const outbox = useTabletConnection(({ outbox }) => outbox);
  const [adding, setAdding] = useState(false);
  if (!state)
    return (
      <div className="tablet-loading">
        <ConnectionBanner />
        Aucune compétition chargée.
      </div>
    );
  const pendingIds = new Set(
    outbox
      .filter(({ cmd }) => cmd.kind === "RESOLVE_PROPOSAL")
      .map(({ cmd }) =>
        cmd.kind === "RESOLVE_PROPOSAL" ? cmd.proposalId : "",
      ),
  );
  const queue = state.penalties.filter(
    ({ status }) => status === "proposed" || status === "awaiting-president",
  );
  return (
    <div className="tablet-app president">
      <ConnectionBanner />
      <TabletHeader />
      <main className="tablet-content president-content">
        <div className="president-title">
          <div>
            <p className="eyebrow">Président du jury</p>
            <h1>Cartons et malus</h1>
          </div>
          <button
            className="tablet-button primary"
            onClick={() => setAdding(true)}
          >
            + Ajouter un carton
          </button>
        </div>
        {state.info.mode === "choreo" && <PresidentVotePanel state={state} />}
        {queue.length === 0 ? (
          <div className="empty-tablet">
            <h2>Aucun carton en attente</h2>
            <p>Les propositions de la table apparaîtront ici.</p>
          </div>
        ) : (
          <div className="proposal-queue">
            {queue.map((proposal) => {
              const entity = entityName(state, proposal.entityId);
              const definition =
                proposal.kind === "card"
                  ? state.rulesProfile?.cards.find(
                      ({ id }) => id === proposal.reasonCode,
                    )
                  : state.rulesProfile?.fixedPenalties.find(
                      ({ id }) => id === proposal.penaltyId,
                    );
              const greenBonus =
                proposal.card === "green"
                  ? state.rulesProfile?.bonuses.find(
                      ({ id }) => id === "greenCard",
                    )
                  : undefined;
              const label =
                proposal.customLabel ??
                definition?.label ??
                greenBonus?.label ??
                "Sanction";
              const value =
                proposal.customValue ??
                greenBonus?.value ??
                (definition &&
                "effect" in definition &&
                definition.effect.kind === "points"
                  ? definition.effect.value
                  : definition && "value" in definition
                    ? definition.value
                    : null);
              const requiresVote = proposalRequiresVote(state, proposal);
              const relatedVote = state.votes.find(
                ({ subject }) =>
                  subject.kind === "penalty" &&
                  subject.proposalId === proposal.id,
              );
              return (
                <article
                  className={`proposal-card ${proposal.card ?? "penalty"}`}
                  key={proposal.id}
                >
                  <div>
                    <span className="card-chip">
                      {proposal.card ? `Carton ${proposal.card}` : "Malus"}
                    </span>
                    <h2>{label}</h2>
                    <p>
                      {entity}
                      {proposal.count > 1 ? ` · ×${proposal.count}` : ""}
                    </p>
                    <strong>
                      {proposal.card === "black"
                        ? "Éliminé"
                        : value !== null
                          ? value.toLocaleString("fr-FR")
                          : "Décision"}
                    </strong>
                  </div>
                  <div className="proposal-actions">
                    {proposal.status === "proposed" && requiresVote ? (
                      <button
                        className="tablet-button primary"
                        disabled={
                          relatedVote?.status === "open" ||
                          state.votes.some(({ status }) => status === "open")
                        }
                        onClick={() =>
                          void send({
                            kind: "OPEN_VOTE",
                            subject: {
                              kind: "penalty",
                              proposalId: proposal.id,
                            },
                          })
                        }
                      >
                        {relatedVote?.status === "open"
                          ? "Vote en cours"
                          : "Soumettre au vote"}
                      </button>
                    ) : (
                      <>
                        <button
                          className="tablet-button"
                          disabled={pendingIds.has(proposal.id)}
                          onClick={() =>
                            void send({
                              kind: "RESOLVE_PROPOSAL",
                              proposalId: proposal.id,
                              decision: "rejected",
                            })
                          }
                        >
                          Refuser
                        </button>
                        <button
                          className="tablet-button primary"
                          disabled={pendingIds.has(proposal.id)}
                          onClick={() => {
                            if (
                              proposal.card === "black" &&
                              !window.confirm(
                                "Le carton noir élimine ce pratiquant. Confirmer ?",
                              )
                            )
                              return;
                            void send({
                              kind: "RESOLVE_PROPOSAL",
                              proposalId: proposal.id,
                              decision: "validated",
                            });
                          }}
                        >
                          {proposal.card === "black" ? "Éliminer" : "Valider"}
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {adding && (
          <CustomCardDialog state={state} onClose={() => setAdding(false)} />
        )}
      </main>
    </div>
  );
}

function proposalRequiresVote(
  state: CompetitionState,
  proposal: CompetitionState["penalties"][number],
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
  const definition = profile.cards.find(({ id }) => id === proposal.reasonCode);
  return definition
    ? definition.requiresVote &&
        profile.vote.votedEvents.includes("cards") &&
        !profile.vote.exemptCardIds.includes(definition.id)
    : profile.vote.votedEvents.includes("cards");
}

function PresidentVotePanel({
  state,
}: {
  state: CompetitionState;
}): React.JSX.Element {
  const send = useTabletConnection(({ send }) => send);
  const active = state.votes.find(({ status }) => status === "open");
  const current =
    state.passages.find(({ id }) => id === state.conduct.currentPassageId) ??
    [...state.passages].reverse().find(({ status }) => status === "done");
  if (!active)
    return (
      <section className="president-vote-panel">
        <h2>Vote du jury</h2>
        <button
          className="tablet-button green"
          disabled={!current}
          onClick={() =>
            current &&
            void send({
              kind: "OPEN_VOTE",
              subject: { kind: "greenCard", passageId: current.id },
            })
          }
        >
          Proposer un carton vert
        </button>
      </section>
    );
  const choices = Object.values(active.ballots);
  const offline = active.electorate.filter(
    (slotId) => !state.slots.find((slot) => slot.slotId === slotId)?.connected,
  );
  return (
    <section className="president-vote-panel active">
      <p className="eyebrow">Vote en cours</p>
      <h2>
        {active.subject.kind === "greenCard"
          ? "Carton vert"
          : "Proposition de pénalité"}
      </h2>
      <strong>
        {choices.length}/{active.electorate.length} exprimés —{" "}
        {choices.filter((choice) => choice === "for").length} pour ·{" "}
        {choices.filter((choice) => choice === "against").length} contre ·{" "}
        {choices.filter((choice) => choice === "abstain").length} abstention
      </strong>
      {offline.map((slotId) => (
        <p className="offline-voter" key={slotId}>
          Juge {slotId.split("-")[1]} hors ligne — son silence compte contre
          l’adoption
        </p>
      ))}
      <p>Sans majorité stricte du jury, la proposition est rejetée.</p>
      <div className="proposal-actions">
        <button
          className="tablet-button"
          onClick={() =>
            void send({ kind: "CLOSE_VOTE", voteId: active.id, cancel: true })
          }
        >
          Annuler le vote
        </button>
        <button
          className="tablet-button primary"
          onClick={() => void send({ kind: "CLOSE_VOTE", voteId: active.id })}
        >
          Clore le vote
        </button>
      </div>
    </section>
  );
}

function CustomCardDialog({
  state,
  onClose,
}: {
  state: CompetitionState;
  onClose: () => void;
}): React.JSX.Element {
  const send = useTabletConnection(({ send }) => send);
  const current = state.passages.find(
    ({ id }) => id === state.conduct.currentPassageId,
  );
  const entities = state.info.mode === "kata" ? state.competitors : state.teams;
  const [entityId, setEntityId] = useState(
    current?.entityId ?? entities[0]?.id ?? "",
  );
  const [passageId, setPassageId] = useState(current?.id ?? "");
  const [card, setCard] = useState<"yellow" | "red" | "black">("yellow");
  const [label, setLabel] = useState("");
  const standardValue = (color: "yellow" | "red" | "black"): number | null => {
    const definition = state.rulesProfile?.cards.find(
      ({ color: candidate, enabled, effect }) =>
        candidate === color && enabled && effect.kind === "points",
    );
    return definition?.effect.kind === "points"
      ? definition.effect.value
      : color === "yellow"
        ? -0.5
        : color === "red"
          ? -1
          : null;
  };
  const [value, setValue] = useState(String(standardValue("yellow") ?? ""));
  const motifs =
    state.rulesProfile?.cards.filter(
      ({ color, enabled }) => color === card && enabled,
    ) ?? [];
  return (
    <div className="modal-backdrop">
      <form
        className="custom-card-dialog"
        onSubmit={(event) => {
          event.preventDefault();
          if (
            card === "black" &&
            !window.confirm("Le carton noir élimine ce pratiquant. Confirmer ?")
          )
            return;
          void send({
            kind: "ADD_CUSTOM_CARD",
            entityId,
            passageId: passageId || null,
            card,
            customLabel: label,
            ...(card === "black" ? {} : { value: Number(value) }),
          })
            .then(onClose)
            .catch(() => undefined);
        }}
      >
        <div className="modal-title">
          <h2>Ajouter un carton</h2>
          <button type="button" onClick={onClose}>
            ×
          </button>
        </div>
        <label>
          Pratiquant
          <select
            value={entityId}
            onChange={(event) => {
              setEntityId(event.target.value);
              setPassageId("");
            }}
          >
            {entities.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entityName(state, entity.id)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Passage
          <select
            value={passageId}
            onChange={(event) => setPassageId(event.target.value)}
          >
            <option value="">Hors passage / a posteriori</option>
            {state.passages
              .filter(({ entityId: id }) => id === entityId)
              .map((passage) => (
                <option key={passage.id} value={passage.id}>
                  {passage.run === "run1" ? "1er passage" : "2e passage"} ·{" "}
                  {passage.status}
                </option>
              ))}
          </select>
        </label>
        <fieldset>
          <legend>Couleur</legend>
          <div className="card-color-options">
            {(["yellow", "red", "black"] as const).map((color) => (
              <button
                aria-pressed={card === color}
                className={color}
                key={color}
                type="button"
                onClick={() => {
                  setCard(color);
                  setValue(String(standardValue(color) ?? ""));
                  setLabel("");
                }}
              >
                {color === "yellow"
                  ? "Jaune"
                  : color === "red"
                    ? "Rouge"
                    : "Noir"}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Motif
          <select
            value={
              motifs.some(({ label: motif }) => motif === label)
                ? label
                : "custom"
            }
            onChange={(event) =>
              setLabel(
                event.target.value === "custom" ? "" : event.target.value,
              )
            }
          >
            <option value="custom">Libellé personnalisé</option>
            {motifs.map((motif) => (
              <option key={motif.id} value={motif.label}>
                {motif.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Libellé
          <input
            required
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Comportement dangereux hors passage"
          />
        </label>
        {card !== "black" && (
          <label>
            Valeur
            <input
              required
              type="number"
              max="-0.01"
              step="0.25"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
        )}
        <p className="effect-preview">
          Effet :{" "}
          {card === "black"
            ? "Élimination"
            : `${Number(value).toLocaleString("fr-FR")} sur la note finale`}
        </p>
        <div className="modal-actions">
          <button className="tablet-button" type="button" onClick={onClose}>
            Annuler
          </button>
          <button className="tablet-button primary" type="submit">
            {card === "black" ? "Éliminer" : "Ajouter le carton"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function TabletApp(): React.JSX.Element {
  const state = useTabletConnection((value) => value.state);
  return (
    <>
      {state?.info.demo && (
        <div className="demo-banner">Mode démo — aucune donnée officielle</div>
      )}
      <Pairing />
    </>
  );
}
