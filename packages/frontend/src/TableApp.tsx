import type {
  CompetitionState,
  Competitor,
  Mode,
  RulesProfile,
  RunId,
} from "@kcsl/shared";
import {
  computeCompetitionRanking,
  computeCompetitionResults,
} from "@kcsl/shared";
import { useEffect, useMemo, useRef, useState } from "react";

import { parseChoreoCsv, parseFff, type ImportReport } from "./lib/importers";
import { useTableConnection } from "./lib/table-client";
import { RulesProfileEditor } from "./RulesProfileEditor";

type View =
  | "competition"
  | "profiles"
  | "participants"
  | "orders"
  | "conduct"
  | "results"
  | "pairing"
  | "audit"
  | "exports";

interface ProfileSummary {
  id: string;
  name: string;
  mode: Mode;
  season: string;
  version: number;
  builtin: boolean;
}

function Button({
  children,
  className = "",
  variant = "secondary",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
}): React.JSX.Element {
  return (
    <button className={`button button--${variant} ${className}`} {...props}>
      {children}
    </button>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function formatMode(mode: Mode): string {
  return mode === "kata" ? "Kata" : "Chorégraphie";
}

function entityName(state: CompetitionState, id: string): string {
  const competitor = state.competitors.find((candidate) => candidate.id === id);
  if (competitor) return `${competitor.lastName} ${competitor.firstName}`;
  return (
    state.teams.find((candidate) => candidate.id === id)?.name ??
    "Participant inconnu"
  );
}

function statusLabel(status: string): string {
  return (
    (
      {
        pending: "À venir",
        running: "En cours",
        paused: "En pause",
        done: "Terminé",
        draft: "Brouillon",
        validated: "Validée",
        forfeit: "Forfait",
        withdrawn: "Abandon",
        eliminated: "Éliminé",
      } as Record<string, string>
    )[status] ?? status
  );
}

function Home({
  onNew,
  onResume,
}: {
  onNew: () => void;
  onResume: () => void;
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  const [demoChoice, setDemoChoice] = useState(false);
  const [competitions, setCompetitions] = useState<
    Array<{
      competitionId: string;
      name: string;
      mode: Mode;
      date: string;
      status: string;
    }>
  >([]);
  useEffect(() => {
    void fetch("/api/competitions")
      .then((response) => response.json())
      .then(setCompetitions);
  }, []);
  const current = competitions.at(-1);
  return (
    <div className="home-shell">
      <header className="home-brand">
        <p className="eyebrow" data-testid="foundation-title">
          Kata · Chorégraphie
        </p>
        <h1>Table de marque</h1>
        <p>Préparez et conduisez votre compétition, même sans internet.</p>
      </header>
      {current ? (
        <section className="resume-card">
          <p className="eyebrow">Reprendre la compétition en cours</p>
          <h2>{current.name}</h2>
          <p>
            {formatMode(current.mode)} · {current.date} ·{" "}
            {statusLabel(current.status)}
          </p>
          <Button
            variant="primary"
            onClick={() =>
              void send({
                kind: "LOAD_COMPETITION",
                competitionId: current.competitionId,
              }).then(onResume)
            }
          >
            Reprendre
          </Button>
        </section>
      ) : (
        <section className="empty-welcome">
          <h2>Bienvenue</h2>
          <p>Créez votre première compétition pour commencer.</p>
        </section>
      )}
      <div className="home-actions">
        <Button onClick={onNew}>Nouvelle compétition</Button>
        <Button variant="ghost" disabled>
          Ouvrir un fichier…
        </Button>
        <Button
          variant="ghost"
          onClick={() => setDemoChoice((value) => !value)}
        >
          Mode démo
        </Button>
      </div>
      {demoChoice && (
        <section
          className="demo-choice"
          aria-label="Choisir le mode de démonstration"
        >
          <strong>Entraîner le jury en :</strong>
          <Button
            onClick={() =>
              void send({ kind: "START_DEMO", mode: "kata", seed: 42 }).then(
                onResume,
              )
            }
          >
            Kata
          </Button>
          <Button
            onClick={() =>
              void send({ kind: "START_DEMO", mode: "choreo", seed: 42 }).then(
                onResume,
              )
            }
          >
            Chorégraphie
          </Button>
        </section>
      )}
    </div>
  );
}

function NewCompetition({
  onCancel,
  onCreated,
}: {
  onCancel: () => void;
  onCreated: () => void;
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  const [mode, setMode] = useState<Mode>("kata");
  const [error, setError] = useState<string | null>(null);
  async function submit(
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      await send({
        kind: "CREATE_COMPETITION",
        name: String(data.get("name")),
        mode,
        category: mode === "kata" ? "dulon" : String(data.get("category")),
        date: String(data.get("date")),
        level: String(data.get("level")) as "regional" | "national",
        judgesCount: Number(data.get("judgesCount")),
      });
      onCreated();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Création impossible.",
      );
    }
  }
  return (
    <div className="dialog-page">
      <span className="sr-only" data-testid="foundation-title">
        Kata · Chorégraphie
      </span>
      <header>
        <p className="eyebrow">Préparation</p>
        <h1>Nouvelle compétition</h1>
        <p>
          Vous pourrez encore modifier ces informations avant le début de
          l’épreuve.
        </p>
      </header>
      <form className="form-card" onSubmit={(event) => void submit(event)}>
        <Field label="Nom de la compétition">
          <input name="name" required placeholder="Open Kata de Test" />
        </Field>
        <fieldset>
          <legend>Mode</legend>
          <div className="segmented">
            <label>
              <input
                type="radio"
                checked={mode === "kata"}
                onChange={() => setMode("kata")}
              />{" "}
              Kata
            </label>
            <label>
              <input
                type="radio"
                checked={mode === "choreo"}
                onChange={() => setMode("choreo")}
              />{" "}
              Chorégraphie
            </label>
          </div>
        </fieldset>
        {mode === "choreo" && (
          <Field label="Catégorie">
            <select name="category">
              <option value="duel">Duel</option>
              <option value="battle">Bataille</option>
              <option value="ensemble">Mouvement d’ensemble</option>
            </select>
          </Field>
        )}
        <div className="form-grid">
          <Field label="Niveau">
            <select name="level">
              <option value="regional">Régional</option>
              <option value="national">National</option>
            </select>
          </Field>
          <Field label="Date">
            <input
              name="date"
              type="date"
              required
              defaultValue={new Date().toISOString().slice(0, 10)}
            />
          </Field>
        </div>
        <Field label="Nombre de juges">
          <input
            name="judgesCount"
            type="number"
            min="1"
            max="12"
            defaultValue="3"
            required
          />
        </Field>
        {error && <p className="alert alert--error">{error}</p>}
        <div className="form-actions">
          <Button type="button" variant="ghost" onClick={onCancel}>
            Annuler
          </Button>
          <Button type="submit" variant="primary">
            Créer la compétition
          </Button>
        </div>
      </form>
    </div>
  );
}

function CompetitionPanel({
  state,
}: {
  state: CompetitionState;
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  return (
    <Panel
      title="Compétition"
      description="Les modifications sont enregistrées automatiquement."
    >
      <form
        className="form-card compact"
        onChange={(event) => {
          const form = event.currentTarget;
          const data = new FormData(form);
          void send({
            kind: "UPDATE_COMPETITION",
            name: String(data.get("name")),
            category: String(data.get("category")),
            date: String(data.get("date")),
            level: String(data.get("level")) as "regional" | "national",
            judgesCount: Number(data.get("judgesCount")),
          });
        }}
      >
        <Field label="Nom">
          <input name="name" defaultValue={state.info.name} />
        </Field>
        <div className="form-grid">
          <Field label="Mode">
            <input value={formatMode(state.info.mode)} disabled />
          </Field>
          <Field label="Catégorie">
            <input name="category" defaultValue={state.info.category} />
          </Field>
        </div>
        <div className="form-grid">
          <Field label="Niveau">
            <select name="level" defaultValue={state.info.level}>
              <option value="regional">Régional</option>
              <option value="national">National</option>
            </select>
          </Field>
          <Field label="Date">
            <input name="date" type="date" defaultValue={state.info.date} />
          </Field>
        </div>
        <Field label="Nombre de juges">
          <input
            name="judgesCount"
            type="number"
            min="1"
            max="12"
            defaultValue={state.info.judgesCount}
          />
        </Field>
        <p className="hint">
          Règlement assigné :{" "}
          <strong>
            {state.rulesProfile?.name ?? "Aucun — choisissez un règlement"}
          </strong>
        </p>
      </form>
    </Panel>
  );
}

function ProfilesPanel({
  state,
}: {
  state: CompetitionState;
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [selectedId, setSelectedId] = useState(state.rulesProfile?.id ?? "");
  const [profile, setProfile] = useState<RulesProfile | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const refresh = async (prefer?: string): Promise<void> => {
    const list = (await fetch("/api/profiles").then((response) =>
      response.json(),
    )) as ProfileSummary[];
    setProfiles(list);
    setSelectedId(
      prefer ??
        (selectedId ||
          list.find(({ mode }) => mode === state.info.mode)?.id ||
          ""),
    );
  };
  useEffect(() => {
    void refresh();
  }, []);
  useEffect(() => {
    if (!selectedId) {
      setProfile(null);
      return;
    }
    void fetch(`/api/profiles/${selectedId}`)
      .then((response) => response.json())
      .then(setProfile);
  }, [selectedId]);
  async function duplicate(): Promise<void> {
    const response = await fetch(`/api/profiles/${selectedId}/duplicate`, {
      method: "POST",
    });
    const result = (await response.json()) as { id: string };
    await refresh(result.id);
  }
  async function save(): Promise<void> {
    if (!profile) return;
    if (
      state.rulesProfile?.id === profile.id &&
      !window.confirm(
        "Ce règlement est utilisé par la compétition en cours. Confirmer sa modification ?",
      )
    )
      return;
    const response = await fetch(`/api/profiles/${profile.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    });
    if (!response.ok)
      window.alert(((await response.json()) as { error: string }).error);
    else await refresh(profile.id);
  }
  async function importProfile(file: File): Promise<void> {
    const text = await file.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      window.alert("Le fichier n’est pas un profil de règlement valide.");
      return;
    }
    const response = await fetch("/api/profiles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed),
    });
    if (!response.ok)
      window.alert(((await response.json()) as { error: string }).error);
    else await refresh(((await response.json()) as { id: string }).id);
  }
  async function deleteProfile(): Promise<void> {
    if (
      !profile ||
      !window.confirm(`Supprimer le profil « ${profile.name} » ?`)
    )
      return;
    const response = await fetch(`/api/profiles/${profile.id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      window.alert(((await response.json()) as { error: string }).error);
      return;
    }
    setProfile(null);
    await refresh(
      profiles.find(
        (candidate) =>
          candidate.id !== profile.id && candidate.mode === state.info.mode,
      )?.id,
    );
  }
  return (
    <Panel
      title="Règlements"
      description="Dupliquez un profil officiel pour l’adapter à votre saison."
    >
      <div className="profile-layout">
        <aside className="profile-rail">
          {profiles.map((candidate) => (
            <button
              key={candidate.id}
              className={
                candidate.id === selectedId
                  ? "profile-item active"
                  : "profile-item"
              }
              onClick={() => setSelectedId(candidate.id)}
            >
              <span>{candidate.name}</span>
              <small>
                {candidate.builtin
                  ? "Officiel"
                  : `Révision ${candidate.version}`}
              </small>
            </button>
          ))}
        </aside>
        <section className="profile-detail">
          {profile ? (
            <>
              <div className="section-heading">
                <div>
                  <h3>{profile.name}</h3>
                  <p>
                    {profile.season} · {formatMode(profile.mode)}
                  </p>
                </div>
                {profile.builtin && <span className="badge">Officiel</span>}
              </div>
              <div className="configurable-parameters">
                <strong>Paramètres personnalisables du règlement</strong>
                <p>
                  Les valeurs du profil officiel sont des valeurs initiales. La
                  personne qui crée le règlement peut les adapter après
                  duplication.
                </p>
                <div>
                  {profile.configurable.map((path) => (
                    <span
                      className="badge"
                      key={path}
                      title={`Paramètre enregistré dans le règlement : ${path}`}
                    >
                      {path}
                    </span>
                  ))}
                </div>
              </div>
              <RulesProfileEditor
                disabled={profile.builtin}
                profile={profile}
                onChange={setProfile}
              />
              <div className="button-row">
                {profile.builtin ? (
                  <Button variant="primary" onClick={() => void duplicate()}>
                    Dupliquer pour la saison suivante
                  </Button>
                ) : (
                  <Button variant="primary" onClick={() => void save()}>
                    Enregistrer le profil
                  </Button>
                )}
                <Button
                  onClick={() =>
                    void send({ kind: "ASSIGN_RULES_PROFILE", profile })
                  }
                >
                  Assigner à la compétition
                </Button>
                <a
                  className="button button--ghost"
                  href={`/api/profiles/${profile.id}`}
                  download
                >
                  Exporter en JSON
                </a>
                {!profile.builtin && (
                  <Button variant="ghost" onClick={() => void deleteProfile()}>
                    Supprimer le profil
                  </Button>
                )}
              </div>
            </>
          ) : (
            <p>Choisissez un profil.</p>
          )}
        </section>
      </div>
      <div className="button-row">
        <input
          ref={input}
          hidden
          type="file"
          accept="application/json,.json"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importProfile(file);
          }}
        />
        <Button variant="ghost" onClick={() => input.current?.click()}>
          Importer un profil JSON
        </Button>
      </div>
    </Panel>
  );
}

function ParticipantsPanel({
  state,
}: {
  state: CompetitionState;
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  const fileInput = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<ImportReport<unknown> | null>(null);
  const [manual, setManual] = useState(false);
  const entities = state.info.mode === "kata" ? state.competitors : state.teams;
  async function importFile(file: File): Promise<void> {
    if (state.info.mode === "kata") {
      const parsed = await parseFff(file);
      setReport(parsed);
      if (parsed.entries.length > 0)
        await send({ kind: "IMPORT_COMPETITORS", competitors: parsed.entries });
    } else {
      const parsed = await parseChoreoCsv(file);
      setReport(parsed);
      for (const team of parsed.entries)
        await send({ kind: "UPSERT_TEAM", team });
    }
  }
  async function addManual(
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const competitor: Competitor = {
      id: crypto.randomUUID(),
      lastName: String(data.get("lastName")).toUpperCase(),
      firstName: String(data.get("firstName")),
      license: String(data.get("license")) || null,
      club: String(data.get("club")) || null,
      ligue: null,
      birthDate: null,
      sex: null,
      nation: "FRA",
      status: "active",
    };
    await send({ kind: "UPSERT_COMPETITOR", competitor });
    setManual(false);
  }
  return (
    <Panel
      title="Participants"
      description={
        state.info.mode === "kata"
          ? "Importez les pratiquants puis précisez leur partition technique."
          : "Importez les équipes, leurs rôles et leur projet chorégraphique."
      }
    >
      <div className="toolbar">
        <input
          hidden
          ref={fileInput}
          type="file"
          accept={state.info.mode === "kata" ? ".fff" : ".csv"}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importFile(file);
          }}
        />
        <Button variant="primary" onClick={() => fileInput.current?.click()}>
          Importer{" "}
          {state.info.mode === "kata" ? "un fichier .fff" : "un fichier CSV"}
        </Button>
        {state.info.mode === "kata" && (
          <Button onClick={() => setManual(true)}>Ajouter manuellement</Button>
        )}
        <span className="count">
          {entities.length}{" "}
          {state.info.mode === "kata" ? "pratiquants" : "équipes"}
        </span>
      </div>
      {report && (
        <div
          className={
            report.errors.length
              ? "import-report alert alert--wait"
              : "import-report alert alert--success"
          }
        >
          <strong>
            {report.entries.length}{" "}
            {report.entries.length > 1 ? "lignes importées" : "ligne importée"}
            {report.errors.length ? `, ${report.errors.length} ignorées` : ""}
          </strong>
          {report.errors.map((error) => (
            <p key={`${error.line}-${error.reason}`}>
              Ligne {error.line || "équipe"} : {error.reason}
            </p>
          ))}
          {report.warnings.map((warning) => (
            <p key={warning}>Attention : {warning}</p>
          ))}
        </div>
      )}
      {manual && (
        <form
          className="inline-form"
          onSubmit={(event) => void addManual(event)}
        >
          <Field label="Nom">
            <input name="lastName" required />
          </Field>
          <Field label="Prénom">
            <input name="firstName" required />
          </Field>
          <Field label="Licence (facultative)">
            <input name="license" />
          </Field>
          <Field label="Club">
            <input name="club" />
          </Field>
          <Button type="submit" variant="primary">
            Ajouter
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setManual(false)}
          >
            Annuler
          </Button>
        </form>
      )}
      {entities.length === 0 ? (
        <div className="empty-state">
          <h3>Aucun participant</h3>
          <p>
            {state.info.mode === "kata"
              ? "Importer un fichier .fff"
              : "Importer un fichier CSV"}{" "}
            pour constituer la liste.
          </p>
          <Button onClick={() => fileInput.current?.click()}>
            Choisir un fichier
          </Button>
        </div>
      ) : (
        <div className="participant-list">
          {state.info.mode === "kata"
            ? state.competitors.map((competitor) => (
                <CompetitorRow
                  key={competitor.id}
                  competitor={competitor}
                  state={state}
                />
              ))
            : state.teams.map((team) => (
                <TeamRow key={team.id} team={team} state={state} />
              ))}
        </div>
      )}
    </Panel>
  );
}

function TeamRow({
  team,
  state,
}: {
  team: CompetitionState["teams"][number];
  state: CompetitionState;
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  const project = state.choreoProjects[team.id];
  const [phraseCount, setPhraseCount] = useState(project?.phrases.length ?? 4);
  async function saveProject(): Promise<void> {
    const existing = project?.phrases ?? [];
    await send({
      kind: "SET_CHOREO_PROJECT",
      teamId: team.id,
      project: {
        title: project?.title ?? team.name,
        phrases: Array.from(
          { length: phraseCount },
          (_, index) =>
            existing[index] ?? {
              index,
              label: `Phrase ${index + 1}`,
              classification: "simple",
            },
        ),
        announcedPerformanceMs: project?.announcedPerformanceMs ?? null,
        announcedOppositionMs: project?.announcedOppositionMs ?? null,
        notes: project?.notes ?? null,
      },
    });
  }
  async function updateClass(
    index: number,
    classification: "simple" | "complex" | "advanced",
  ): Promise<void> {
    const phrases = [...(project?.phrases ?? [])];
    const phrase = phrases[index];
    if (!project || !phrase) return;
    phrases[index] = { ...phrase, classification };
    await send({
      kind: "SET_CHOREO_PROJECT",
      teamId: team.id,
      project: { ...project, phrases },
    });
  }
  return (
    <details className="participant-card">
      <summary>
        <div>
          <h3>{team.name}</h3>
          <p>
            {team.club ?? "Club non renseigné"} · {team.members.length} membres
          </p>
        </div>
        <span className="badge">
          {team.members.find(({ isCaptain }) => isCaptain)?.firstName ??
            "Sans capitaine"}{" "}
          · capitaine
        </span>
      </summary>
      <div className="participant-details">
        <h4>Membres et rôles</h4>
        <ul className="member-list">
          {team.members.map((member) => (
            <li key={member.id}>
              <strong>
                {member.lastName} {member.firstName}
              </strong>
              <span>
                {member.role === "competitor"
                  ? "Combattant"
                  : member.role === "extra"
                    ? "Figurant"
                    : "Assistant plateau"}
                {member.isCaptain ? " · capitaine" : ""}
              </span>
            </li>
          ))}
        </ul>
        <h4>Projet chorégraphique</h4>
        {project ? (
          <div className="phrase-list">
            {project.phrases.map((phrase) => (
              <label key={phrase.index}>
                <span>{phrase.label ?? `Phrase ${phrase.index + 1}`}</span>
                <select
                  value={phrase.classification}
                  onChange={(event) =>
                    void updateClass(
                      phrase.index,
                      event.target.value as "simple" | "complex" | "advanced",
                    )
                  }
                >
                  <option value="simple">Simple · 0,8</option>
                  <option value="complex">Complexe · 0,9</option>
                  <option value="advanced">Avancée · 1,0</option>
                </select>
              </label>
            ))}
          </div>
        ) : (
          <p>Aucun projet renseigné.</p>
        )}
        <div className="button-row">
          <Field label="Nombre de phrases">
            <input
              type="number"
              min="1"
              value={phraseCount}
              onChange={(event) => setPhraseCount(Number(event.target.value))}
            />
          </Field>
          <Button onClick={() => void saveProject()}>
            {project ? "Mettre à jour le projet" : "Créer le projet"}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              if (window.confirm(`Supprimer l’équipe ${team.name} ?`))
                void send({ kind: "REMOVE_TEAM", teamId: team.id });
            }}
          >
            Supprimer l’équipe
          </Button>
        </div>
      </div>
    </details>
  );
}

function CompetitorRow({
  competitor,
  state,
}: {
  competitor: Competitor;
  state: CompetitionState;
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  const cells =
    state.rulesProfile?.units.kind === "fixedCells"
      ? state.rulesProfile.units.cells
      : [];
  const order = state.cellOrders[competitor.id] ?? cells.map(({ id }) => id);
  const connections = state.declaredConnections[competitor.id] ?? [];
  return (
    <details className="participant-card">
      <summary>
        <div>
          <h3>
            {competitor.lastName} <span>{competitor.firstName}</span>
          </h3>
          <p>
            {competitor.club ?? "Club non renseigné"} ·{" "}
            {competitor.license ?? "Sans licence"}
          </p>
        </div>
        {competitor.status !== "active" && (
          <span className="status-chip">{statusLabel(competitor.status)}</span>
        )}
      </summary>
      <div className="participant-details">
        <h4>Partition technique</h4>
        {cells.length ? (
          <>
            <p>
              Ordre des cellules :{" "}
              {order
                .map((id) => cells.find((cell) => cell.id === id)?.form ?? id)
                .join(" → ")}
            </p>
            <div className="connection-list">
              {order.slice(0, -1).map((cellId) => (
                <label key={cellId}>
                  <input
                    type="checkbox"
                    checked={connections.includes(cellId)}
                    onChange={(event) => {
                      const afterCellIds = event.target.checked
                        ? [...connections, cellId]
                        : connections.filter((id) => id !== cellId);
                      void send({
                        kind: "SET_DECLARED_CONNECTIONS",
                        competitorId: competitor.id,
                        afterCellIds,
                      });
                    }}
                  />{" "}
                  Connexion après {cells.find(({ id }) => id === cellId)?.form}
                </label>
              ))}
            </div>
            <Button
              onClick={() =>
                void send({
                  kind: "SET_CELL_ORDER",
                  competitorId: competitor.id,
                  cellIds: order,
                })
              }
            >
              Confirmer l’ordre C1 → C6
            </Button>
          </>
        ) : (
          <p>Assignez d’abord un règlement pour définir les cellules.</p>
        )}
        <div className="button-row">
          <Button
            variant="ghost"
            onClick={() => {
              const reason = window.prompt("Motif du forfait");
              if (reason !== null)
                void send({
                  kind: "SET_COMPETITOR_STATUS",
                  entityId: competitor.id,
                  status: "forfeit",
                  reason,
                });
            }}
          >
            Marquer forfait
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              if (
                window.confirm(
                  `Supprimer ${competitor.lastName} ${competitor.firstName} ?`,
                )
              )
                void send({
                  kind: "REMOVE_COMPETITOR",
                  competitorId: competitor.id,
                }).catch((error) => window.alert(error.message));
            }}
          >
            Supprimer
          </Button>
        </div>
      </div>
    </details>
  );
}

function OrdersPanel({
  state,
}: {
  state: CompetitionState;
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  const activeIds = (
    state.info.mode === "kata" ? state.competitors : state.teams
  )
    .filter(({ status }) => status === "active")
    .map(({ id }) => id);
  const orders = (run: RunId): string[] =>
    state.passages
      .filter((passage) => passage.run === run)
      .sort((a, b) => a.order - b.order)
      .map(({ entityId }) => entityId);
  const run1 = orders("run1");
  const run2 = orders("run2");
  const setOrder = async (run: RunId, ids: string[]): Promise<void> => {
    await send({ kind: "SET_RUNNING_ORDER", run, entityIds: ids });
  };
  async function draw(): Promise<void> {
    const shuffled = [...activeIds].sort(() => Math.random() - 0.5);
    await setOrder("run1", shuffled);
    if (state.info.mode === "kata") await setOrder("run2", shuffled);
  }
  return (
    <Panel
      title="Ordres de passage"
      description="Le tirage initial est commun aux deux passages du kata."
    >
      <div className="toolbar">
        <Button
          variant="primary"
          onClick={() => void draw()}
          disabled={!activeIds.length}
        >
          Tirage au sort
        </Button>
        {state.info.mode === "kata" && (
          <Button
            onClick={() => void setOrder("run2", run1)}
            disabled={!run1.length}
          >
            Recopier depuis le 1er passage
          </Button>
        )}
      </div>
      {!activeIds.length ? (
        <div className="empty-state">
          <h3>Aucun participant à ordonner</h3>
          <p>Ajoutez d’abord des participants actifs.</p>
        </div>
      ) : (
        <div
          className={
            state.info.mode === "kata" ? "order-grid" : "order-grid single"
          }
        >
          <OrderColumn
            title={
              state.info.mode === "kata" ? "1er passage" : "Ordre de passage"
            }
            tone="run1"
            ids={run1.length ? run1 : activeIds}
            state={state}
            onChange={(ids) => void setOrder("run1", ids)}
          />
          {state.info.mode === "kata" && (
            <OrderColumn
              title="2e passage"
              tone="run2"
              ids={run2.length ? run2 : activeIds}
              state={state}
              onChange={(ids) => void setOrder("run2", ids)}
            />
          )}
        </div>
      )}
    </Panel>
  );
}

function OrderColumn({
  title,
  tone,
  ids,
  state,
  onChange,
}: {
  title: string;
  tone: "run1" | "run2";
  ids: string[];
  state: CompetitionState;
  onChange: (ids: string[]) => void;
}): React.JSX.Element {
  const move = (index: number, delta: number): void => {
    const next = [...ids];
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    onChange(next);
  };
  return (
    <section className={`order-column ${tone}`}>
      <h3>{title}</h3>
      <ol>
        {ids.map((id, index) => (
          <li key={id}>
            <span className="order-number">{index + 1}</span>
            <strong>{entityName(state, id)}</strong>
            <span>
              <button
                aria-label="Monter"
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                ↑
              </button>
              <button
                aria-label="Descendre"
                disabled={index === ids.length - 1}
                onClick={() => move(index, 1)}
              >
                ↓
              </button>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ConductPanel({
  state,
}: {
  state: CompetitionState;
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  const [run, setRun] = useState<RunId>(state.conduct.currentRun ?? "run1");
  const [selected, setSelected] = useState(
    state.conduct.currentPassageId ?? "",
  );
  const [performanceSeconds, setPerformanceSeconds] = useState("");
  const [oppositionSeconds, setOppositionSeconds] = useState("");
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((value) => value + 1), 250);
    return () => window.clearInterval(id);
  }, []);
  const passages = state.passages
    .filter((passage) => passage.run === run)
    .sort((a, b) => a.order - b.order);
  const passage =
    state.passages.find(
      ({ id }) => id === (state.conduct.currentPassageId ?? selected),
    ) ?? passages[0];
  const formatTimer = (timerId: "passage" | "performance" | "opposition") => {
    const timer = state.conduct.timers[timerId];
    const elapsed =
      timer.accumulatedMs +
      (timer.status === "running" && timer.startedAtServerMs
        ? Date.now() - timer.startedAtServerMs
        : 0);
    return `${String(Math.floor(elapsed / 60_000)).padStart(2, "0")}:${String(Math.floor(elapsed / 1_000) % 60).padStart(2, "0")}${timer.status === "running" ? "" : `,${Math.floor((elapsed % 1_000) / 100)}`}`;
  };
  const timerElapsed = (
    timerId: "passage" | "performance" | "opposition",
  ): number => {
    const timer = state.conduct.timers[timerId];
    return (
      timer.accumulatedMs +
      (timer.status === "running" && timer.startedAtServerMs
        ? Date.now() - timer.startedAtServerMs
        : 0)
    );
  };
  const category = state.rulesProfile?.categories.find(
    ({ id }) => id === state.info.category,
  );
  const timing = category?.timing.find(
    ({ runId }) =>
      runId === (state.info.mode === "choreo" ? "performance" : run),
  );
  async function startPassage(): Promise<void> {
    if (!passage) return;
    if (state.runs[run].status === "pending")
      await send({ kind: "START_RUN", run });
    await send({ kind: "START_PASSAGE", passageId: passage.id });
    if (state.info.mode === "choreo") {
      await send({ kind: "TIMER_RESET", timer: "performance" });
      await send({ kind: "TIMER_RESET", timer: "opposition" });
      await send({ kind: "TIMER_START", timer: "performance" });
    } else {
      await send({ kind: "TIMER_RESET", timer: "passage" });
      await send({ kind: "TIMER_START", timer: "passage" });
    }
  }
  async function endPassage(): Promise<void> {
    if (!passage) return;
    const validated = state.scoresheets.filter(
      ({ passageId, status }) =>
        passageId === passage.id && status === "validated",
    ).length;
    if (
      state.info.mode === "kata" &&
      validated < state.info.judgesCount &&
      !window.confirm(
        `Seulement ${validated}/${state.info.judgesCount} feuilles sont validées. Terminer le passage ?`,
      )
    )
      return;
    await send({ kind: "END_PASSAGE", passageId: passage.id });
  }
  return (
    <Panel
      title="Conduite"
      description="Le chrono est piloté par le serveur et reste exact sans trafic continu."
    >
      {!passages.length ? (
        <div className="empty-state">
          <h3>Aucun ordre de passage</h3>
          <p>Préparez l’ordre avant de lancer la conduite.</p>
        </div>
      ) : (
        <div className="conduct-grid">
          <aside className="passage-rail">
            <div className="run-tabs">
              <button
                className={run === "run1" ? "active run1" : "run1"}
                onClick={() => setRun("run1")}
              >
                1er passage
              </button>
              {state.info.mode === "kata" && (
                <button
                  className={run === "run2" ? "active run2" : "run2"}
                  onClick={() => setRun("run2")}
                >
                  2e passage
                </button>
              )}
            </div>
            {passages.map((candidate) => (
              <button
                key={candidate.id}
                className={
                  candidate.id === passage?.id
                    ? "passage-row active"
                    : "passage-row"
                }
                onClick={() => setSelected(candidate.id)}
              >
                <span>{candidate.order + 1}</span>
                <strong>{entityName(state, candidate.entityId)}</strong>
                <small>{statusLabel(candidate.status)}</small>
              </button>
            ))}
          </aside>
          <section className="current-passage">
            {passage && (
              <>
                <p className="eyebrow">
                  Passage {passage.order + 1} sur {passages.length}
                </p>
                <h3>{entityName(state, passage.entityId)}</h3>
                {state.info.mode === "choreo" ? (
                  <div className="choreo-timers">
                    {(["performance", "opposition"] as const).map((timerId) => {
                      const timerState = state.conduct.timers[timerId];
                      const over =
                        timerId === "performance" &&
                        timing?.maxSeconds !== null &&
                        timing?.maxSeconds !== undefined &&
                        timerElapsed(timerId) > timing.maxSeconds * 1_000;
                      return (
                        <div
                          className={`timer-block ${over ? "over-limit" : ""}`}
                          key={timerId}
                        >
                          <strong>
                            {timerId === "performance"
                              ? "Performance"
                              : "Opposition"}
                          </strong>
                          <div
                            className="timer"
                            aria-label={`Chronomètre ${timerId} ${formatTimer(timerId)}`}
                          >
                            {formatTimer(timerId)}
                          </div>
                          <Button
                            disabled={passage.status !== "running"}
                            onClick={() =>
                              void send({
                                kind:
                                  timerState.status === "running"
                                    ? "TIMER_STOP"
                                    : "TIMER_START",
                                timer: timerId,
                              })
                            }
                          >
                            {timerState.status === "running"
                              ? "Arrêter"
                              : "Démarrer"}
                          </Button>
                        </div>
                      );
                    })}
                    <p className="timer-guidance">
                      Durée attendue : {timing?.minSeconds ?? "—"} à{" "}
                      {timing?.maxSeconds ?? "—"} s · la respiration de{" "}
                      {timing?.opposition?.graceSeconds ?? 0} s est incluse dans
                      l’opposition.
                    </p>
                  </div>
                ) : (
                  <div
                    className="timer"
                    aria-label={`Chronomètre ${formatTimer("passage")}`}
                  >
                    {formatTimer("passage")}
                    <small>chrono du passage</small>
                  </div>
                )}
                {state.info.mode === "choreo" &&
                  passage.status === "running" && (
                    <div className="phrase-pilot">
                      <strong>
                        Phrase {(state.conduct.currentPhraseIndex ?? 0) + 1} /{" "}
                        {state.choreoProjects[passage.entityId]?.phrases
                          .length ?? 0}
                      </strong>
                      <div className="button-row">
                        <Button
                          disabled={
                            (state.conduct.currentPhraseIndex ?? 0) === 0
                          }
                          onClick={() =>
                            void send({
                              kind: "SET_CURRENT_PHRASE",
                              passageId: passage.id,
                              phraseIndex:
                                (state.conduct.currentPhraseIndex ?? 0) - 1,
                            })
                          }
                        >
                          Phrase précédente
                        </Button>
                        <Button
                          variant="primary"
                          disabled={
                            (state.conduct.currentPhraseIndex ?? 0) >=
                            (state.choreoProjects[passage.entityId]?.phrases
                              .length ?? 1) -
                              1
                          }
                          onClick={() =>
                            void send({
                              kind: "SET_CURRENT_PHRASE",
                              passageId: passage.id,
                              phraseIndex:
                                (state.conduct.currentPhraseIndex ?? 0) + 1,
                            })
                          }
                        >
                          Phrase suivante
                        </Button>
                      </div>
                    </div>
                  )}
                <div className="button-row">
                  {passage.status === "pending" && (
                    <Button
                      variant="primary"
                      onClick={() => void startPassage()}
                    >
                      Lancer le passage
                    </Button>
                  )}
                  {passage.status === "running" && (
                    <Button
                      onClick={() =>
                        void (
                          state.info.mode === "kata" &&
                          state.conduct.timers.passage.status === "running"
                            ? send({ kind: "TIMER_STOP", timer: "passage" })
                            : Promise.resolve()
                        ).then(() =>
                          send({
                            kind: "PAUSE_PASSAGE",
                            passageId: passage.id,
                          }),
                        )
                      }
                    >
                      Mettre en pause
                    </Button>
                  )}
                  {passage.status === "paused" && (
                    <Button
                      variant="primary"
                      onClick={() =>
                        void send({
                          kind: "START_PASSAGE",
                          passageId: passage.id,
                        }).then(() =>
                          send({
                            kind: "TIMER_START",
                            timer:
                              state.info.mode === "choreo"
                                ? "performance"
                                : "passage",
                          }),
                        )
                      }
                    >
                      Reprendre
                    </Button>
                  )}
                  {passage.status !== "done" && (
                    <Button variant="ghost" onClick={() => void endPassage()}>
                      Terminer le passage
                    </Button>
                  )}
                  {passage.status === "done" && (
                    <Button
                      variant="primary"
                      disabled={
                        state.publicDisplay.publishedPassageIds.includes(
                          passage.id,
                        ) ||
                        Array.from(
                          { length: state.info.judgesCount },
                          (_, index) => `judge-${index + 1}`,
                        ).some(
                          (slotId) =>
                            !state.scoresheets.some(
                              (sheet) =>
                                sheet.passageId === passage.id &&
                                sheet.judgeSlotId === slotId &&
                                sheet.status === "validated",
                            ),
                        )
                      }
                      onClick={() =>
                        void send({
                          kind: "PUBLISH_RESULT",
                          passageId: passage.id,
                        })
                      }
                    >
                      {state.publicDisplay.publishedPassageIds.includes(
                        passage.id,
                      )
                        ? "Résultat publié"
                        : "Publier sur l’écran public"}
                    </Button>
                  )}
                </div>
                {state.info.mode === "choreo" && (
                  <form
                    className="recorded-times"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void send({
                        kind: "SET_RECORDED_TIMES",
                        passageId: passage.id,
                        performanceMs: Number(performanceSeconds) * 1_000,
                        oppositionMs: Number(oppositionSeconds) * 1_000,
                      });
                    }}
                  >
                    <Field label="Performance mesurée (s)">
                      <input
                        min="0"
                        required
                        type="number"
                        value={performanceSeconds}
                        onChange={(event) =>
                          setPerformanceSeconds(event.target.value)
                        }
                      />
                    </Field>
                    <Field label="Opposition mesurée (s)">
                      <input
                        min="0"
                        required
                        type="number"
                        value={oppositionSeconds}
                        onChange={(event) =>
                          setOppositionSeconds(event.target.value)
                        }
                      />
                    </Field>
                    <Button type="submit">Enregistrer les temps</Button>
                  </form>
                )}
                {passage.timePenaltySuggestion.map((suggestion) => (
                  <div className="time-suggestion" key={suggestion.reasonCode}>
                    <strong>{suggestion.detail}</strong>
                    <span>
                      Proposition calculée — décision humaine obligatoire
                    </span>
                    <Button
                      onClick={() =>
                        void send({
                          kind: "PROPOSE_CARD",
                          entityId: passage.entityId,
                          passageId: passage.id,
                          card: suggestion.card ?? "red",
                          reasonCode: suggestion.reasonCode,
                          count: suggestion.count,
                        })
                      }
                    >
                      Proposer au jury
                    </Button>
                  </div>
                ))}
                <p className="validation-count">
                  {
                    state.scoresheets.filter(
                      ({ passageId, status }) =>
                        passageId === passage.id && status === "validated",
                    ).length
                  }
                  /{state.info.judgesCount} feuilles validées
                </p>
              </>
            )}
          </section>
          <PenaltyPanel
            state={state}
            passageId={passage?.id ?? null}
            entityId={passage?.entityId ?? null}
          />
        </div>
      )}
    </Panel>
  );
}

function PenaltyPanel({
  state,
  passageId,
  entityId,
}: {
  state: CompetitionState;
  passageId: string | null;
  entityId: string | null;
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  const [kind, setKind] = useState<"fixed" | "card">("fixed");
  const [definition, setDefinition] = useState("");
  const fixed = state.rulesProfile?.fixedPenalties ?? [];
  const cards = state.rulesProfile?.cards ?? [];
  const options = kind === "fixed" ? fixed : cards;
  async function propose(): Promise<void> {
    if (!entityId || !definition) return;
    if (kind === "fixed")
      await send({
        kind: "PROPOSE_FIXED_PENALTY",
        entityId,
        passageId,
        penaltyId: definition,
      });
    else {
      const card = cards.find(({ id }) => id === definition);
      await send({
        kind: "PROPOSE_CARD",
        entityId,
        passageId,
        reasonCode: definition,
        card: card?.color ?? "yellow",
      });
    }
    setDefinition("");
  }
  return (
    <aside className="penalty-panel">
      <h3>Cartons et malus</h3>
      <div className="segmented compact">
        <label>
          <input
            type="radio"
            checked={kind === "fixed"}
            onChange={() => setKind("fixed")}
          />{" "}
          Malus
        </label>
        <label>
          <input
            type="radio"
            checked={kind === "card"}
            onChange={() => setKind("card")}
          />{" "}
          Carton
        </label>
      </div>
      <select
        aria-label="Sanction"
        value={definition}
        onChange={(event) => setDefinition(event.target.value)}
      >
        <option value="">Choisir…</option>
        {options.map((option) => (
          <option value={option.id} key={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <Button
        disabled={!definition || !entityId}
        onClick={() => void propose()}
      >
        Proposer
      </Button>
      <div className="penalty-list">
        {state.penalties
          .filter((penalty) => !entityId || penalty.entityId === entityId)
          .map((penalty) => (
            <div className="penalty-entry" key={penalty.id}>
              <span className={`card-dot ${penalty.card ?? "fixed"}`} />
              <div>
                <strong>
                  {penalty.customLabel ??
                    (penalty.penaltyId
                      ? fixed.find(({ id }) => id === penalty.penaltyId)?.label
                      : cards.find(({ id }) => id === penalty.reasonCode)
                          ?.label)}
                </strong>
                <small>
                  {penalty.status === "proposed"
                    ? "En attente du président"
                    : statusLabel(penalty.status)}
                </small>
              </div>
            </div>
          ))}
      </div>
    </aside>
  );
}

function ResultsPanel({
  state,
}: {
  state: CompetitionState;
}): React.JSX.Element {
  const [tab, setTab] = useState<"details" | "ranking">("details");
  const entities = state.info.mode === "kata" ? state.competitors : state.teams;
  const computed = useMemo(() => computeCompetitionResults(state), [state]);
  const ranking = useMemo(() => computeCompetitionRanking(state), [state]);
  const number = (value: number | null | undefined): string =>
    value === null || value === undefined
      ? "—"
      : value.toLocaleString("fr-FR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
  return (
    <Panel
      title="Résultats"
      description="Seules les feuilles validées contribuent aux résultats affichés."
    >
      <div className="tab-list">
        <button
          className={tab === "details" ? "active" : ""}
          onClick={() => setTab("details")}
        >
          Détail par juge
        </button>
        <button
          className={tab === "ranking" ? "active" : ""}
          onClick={() => setTab("ranking")}
        >
          Classement
        </button>
      </div>
      {tab === "details" ? (
        <>
          <div className="results-table">
            <table>
              <thead>
                <tr>
                  <th>Participant</th>
                  <th>
                    {state.info.mode === "choreo"
                      ? "N1 technique"
                      : "Technique"}
                  </th>
                  <th>
                    {state.info.mode === "choreo"
                      ? "N2 artistique"
                      : "Engagement"}
                  </th>
                  <th>Finale {state.info.mode === "choreo" ? "/30" : "/20"}</th>
                  {Array.from(
                    { length: state.info.judgesCount },
                    (_, index) => (
                      <th key={index}>Juge {index + 1}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {entities.map((entity) => {
                  const result = computed.find(
                    ({ entityId }) => entityId === entity.id,
                  )?.result;
                  return (
                    <tr key={entity.id}>
                      <th>{entityName(state, entity.id)}</th>
                      <td>
                        {number(
                          result?.componentScores[
                            state.info.mode === "choreo" ? "n1" : "technical"
                          ],
                        )}
                      </td>
                      <td>
                        {number(
                          result?.componentScores[
                            state.info.mode === "choreo" ? "n2" : "engagement"
                          ],
                        )}
                      </td>
                      <td>{number(result?.finalScore)}</td>
                      {Array.from(
                        { length: state.info.judgesCount },
                        (_, index) => {
                          const sheets = state.scoresheets.filter(
                            ({ judgeSlotId, passageId }) =>
                              judgeSlotId === `judge-${index + 1}` &&
                              passageId.endsWith(entity.id),
                          );
                          const validated = sheets.filter(
                            ({ status }) => status === "validated",
                          ).length;
                          return (
                            <td key={index}>
                              {sheets.length === 0
                                ? "—"
                                : validated === sheets.length &&
                                    sheets.length ===
                                      (state.info.mode === "choreo" ? 1 : 2)
                                  ? "Validée"
                                  : "Brouillon"}
                            </td>
                          );
                        },
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {state.info.mode === "choreo" &&
            computed.some(
              ({ result }) => result?.excludedJudgeScores.length,
            ) && (
              <p className="trimmed-mean-note">
                Notes extrêmes exclues pour la moyenne tronquée.
              </p>
            )}
          <CorrectionEditor state={state} />
        </>
      ) : (
        <div className="results-table">
          <table>
            <thead>
              <tr>
                <th>Rang</th>
                <th>Participant</th>
                <th>Statut</th>
                <th>
                  Note finale {state.info.mode === "choreo" ? "/30" : "/20"}
                </th>
              </tr>
            </thead>
            <tbody>
              {entities.map((entity) => {
                const entry = ranking.find(
                  ({ entityId }) => entityId === entity.id,
                );
                return (
                  <tr key={entity.id}>
                    <td>{entry?.rank ?? "—"}</td>
                    <th>{entityName(state, entity.id)}</th>
                    <td>
                      {entry
                        ? entry.status === "ranked"
                          ? "Classé"
                          : statusLabel(entry.status)
                        : "En attente des notes"}
                    </td>
                    <td>
                      {number(entry?.finalScore)}
                      {entry?.tieBreak && (
                        <span className="tie-break-badge">
                          Départage · {entry.tieBreak.detail}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function CorrectionEditor({
  state,
}: {
  state: CompetitionState;
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  const validated = state.scoresheets.filter(
    ({ status }) => status === "validated",
  );
  const [sheetKey, setSheetKey] = useState("");
  const [cellId, setCellId] = useState("");
  const [criterionId, setCriterionId] = useState("");
  const [passIndex, setPassIndex] = useState(0);
  const [scoreValue, setScoreValue] = useState(0);
  const [reason, setReason] = useState("");
  if (state.info.mode === "choreo")
    return <ChoreoCorrectionEditor state={state} validated={validated} />;
  const cells =
    state.rulesProfile?.units.kind === "fixedCells"
      ? state.rulesProfile.units.cells
      : [];
  const technicalComponent = state.rulesProfile?.components.find(
    (candidate) => candidate.kind === "subtractive",
  );
  const engagementComponent = state.rulesProfile?.components.find(
    (candidate) =>
      candidate.kind === "additiveGrid" && candidate.runId === "run2",
  );
  const selectedSheet = validated.find(
    (candidate) =>
      `${candidate.judgeSlotId}|${candidate.passageId}` === sheetKey,
  );
  const selectedPassage = state.passages.find(
    ({ id }) => id === selectedSheet?.passageId,
  );
  const isEngagement = selectedPassage?.run === "run2";
  const criteria = isEngagement
    ? engagementComponent?.kind === "additiveGrid"
      ? engagementComponent.criteria
      : []
    : technicalComponent?.kind === "subtractive"
      ? technicalComponent.deductions
      : [];
  async function correct(): Promise<void> {
    if (!selectedSheet || !cellId || !criterionId || !reason.trim()) return;
    await send({
      kind: "CORRECT_SCORE",
      judgeSlotId: selectedSheet.judgeSlotId,
      passageId: selectedSheet.passageId,
      patch: isEngagement
        ? {
            op: "SET_ENGAGEMENT",
            cellId,
            criterionId,
            value: scoreValue,
          }
        : {
            op: "ADD_DEDUCTION",
            cellId,
            passIndex,
            criterionId,
          },
      reason,
    });
    setReason("");
  }
  return (
    <section className="correction-editor">
      <div>
        <h3>Corrections tracées</h3>
        <p>
          Chaque correction exige un motif et reste visible dans le journal
          d’audit.
        </p>
      </div>
      {validated.length === 0 ? (
        <p className="hint">Aucune feuille validée à corriger.</p>
      ) : (
        <div className="correction-form">
          <Field label="Feuille">
            <select
              value={sheetKey}
              onChange={(event) => {
                setSheetKey(event.target.value);
                setCellId("");
                setCriterionId("");
              }}
            >
              <option value="">Choisir une feuille…</option>
              {validated.map((sheet) => {
                const passage = state.passages.find(
                  ({ id }) => id === sheet.passageId,
                );
                return (
                  <option
                    key={`${sheet.judgeSlotId}-${sheet.passageId}`}
                    value={`${sheet.judgeSlotId}|${sheet.passageId}`}
                  >
                    {passage ? entityName(state, passage.entityId) : "?"} ·{" "}
                    {sheet.judgeSlotId} · {passage?.run}
                  </option>
                );
              })}
            </select>
          </Field>
          <Field label="Cellule">
            <select
              value={cellId}
              onChange={(event) => setCellId(event.target.value)}
            >
              <option value="">Choisir…</option>
              {cells.map((cell) => (
                <option value={cell.id} key={cell.id}>
                  {cell.label}
                </option>
              ))}
            </select>
          </Field>
          {!isEngagement && (
            <Field label="Passe">
              <input
                type="number"
                min="1"
                value={passIndex + 1}
                onChange={(event) =>
                  setPassIndex(Number(event.target.value) - 1)
                }
              />
            </Field>
          )}
          <Field
            label={isEngagement ? "Critère à corriger" : "Critère à ajouter"}
          >
            <select
              value={criterionId}
              onChange={(event) => setCriterionId(event.target.value)}
            >
              <option value="">Choisir…</option>
              {criteria.map((criterion) => (
                <option value={criterion.id} key={criterion.id}>
                  {criterion.label}
                </option>
              ))}
            </select>
          </Field>
          {isEngagement && (
            <Field label="Nouvelle valeur">
              <input
                type="number"
                min="0"
                step="0.25"
                value={scoreValue}
                onChange={(event) => setScoreValue(Number(event.target.value))}
              />
            </Field>
          )}
          <Field label="Motif obligatoire">
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Ex. erreur de saisie confirmée par le juge"
            />
          </Field>
          <Button
            variant="primary"
            disabled={!sheetKey || !cellId || !criterionId || !reason.trim()}
            onClick={() => void correct()}
          >
            Appliquer la correction
          </Button>
        </div>
      )}
      {state.corrections.length > 0 && (
        <p className="correction-count">
          <span aria-hidden="true">●</span> {state.corrections.length}{" "}
          correction
          {state.corrections.length > 1 ? "s" : ""} tracée
          {state.corrections.length > 1 ? "s" : ""}
        </p>
      )}
    </section>
  );
}

function ChoreoCorrectionEditor({
  state,
  validated,
}: {
  state: CompetitionState;
  validated: CompetitionState["scoresheets"];
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  const [sheetKey, setSheetKey] = useState("");
  const [part, setPart] = useState<"n1" | "n2">("n1");
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [criterionId, setCriterionId] = useState("");
  const [scoreValue, setScoreValue] = useState(0);
  const [reason, setReason] = useState("");
  const selectedSheet = validated.find(
    (sheet) => `${sheet.judgeSlotId}|${sheet.passageId}` === sheetKey,
  );
  const passage = state.passages.find(
    ({ id }) => id === selectedSheet?.passageId,
  );
  const project = passage ? state.choreoProjects[passage.entityId] : undefined;
  const component = state.rulesProfile?.components.find((candidate) =>
    part === "n1"
      ? candidate.kind === "perUnitGrid"
      : candidate.kind === "additiveGrid" && candidate.per === "performance",
  );
  const criteria =
    component?.kind === "perUnitGrid" || component?.kind === "additiveGrid"
      ? component.criteria
      : [];
  return (
    <section className="correction-editor">
      <div>
        <h3>Corrections tracées</h3>
        <p>
          Corrigez une valeur N1 ou N2 après confirmation du juge. Le motif est
          conservé dans le journal d’audit.
        </p>
      </div>
      {validated.length === 0 ? (
        <p className="hint">Aucune feuille validée à corriger.</p>
      ) : (
        <div className="correction-form">
          <Field label="Feuille">
            <select
              value={sheetKey}
              onChange={(event) => setSheetKey(event.target.value)}
            >
              <option value="">Choisir une feuille…</option>
              {validated.map((sheet) => {
                const sheetPassage = state.passages.find(
                  ({ id }) => id === sheet.passageId,
                );
                return (
                  <option
                    key={`${sheet.judgeSlotId}-${sheet.passageId}`}
                    value={`${sheet.judgeSlotId}|${sheet.passageId}`}
                  >
                    {sheetPassage
                      ? entityName(state, sheetPassage.entityId)
                      : "?"}{" "}
                    · {sheet.judgeSlotId}
                  </option>
                );
              })}
            </select>
          </Field>
          <Field label="Composante">
            <select
              value={part}
              onChange={(event) => {
                setPart(event.target.value as "n1" | "n2");
                setCriterionId("");
              }}
            >
              <option value="n1">N1 technique</option>
              <option value="n2">N2 artistique</option>
            </select>
          </Field>
          {part === "n1" && (
            <Field label="Phrase">
              <select
                value={phraseIndex}
                onChange={(event) => setPhraseIndex(Number(event.target.value))}
              >
                {(project?.phrases ?? []).map((phrase) => (
                  <option key={phrase.index} value={phrase.index}>
                    Phrase {phrase.index + 1}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Critère à corriger">
            <select
              value={criterionId}
              onChange={(event) => setCriterionId(event.target.value)}
            >
              <option value="">Choisir…</option>
              {criteria.map((criterion) => (
                <option key={criterion.id} value={criterion.id}>
                  {criterion.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Nouvelle valeur">
            <input
              type="number"
              min="0"
              step="0.25"
              value={scoreValue}
              onChange={(event) => setScoreValue(Number(event.target.value))}
            />
          </Field>
          <Field label="Motif obligatoire">
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Ex. valeur confirmée par le juge"
            />
          </Field>
          <Button
            variant="primary"
            disabled={!selectedSheet || !criterionId || !reason.trim()}
            onClick={() => {
              if (!selectedSheet) return;
              void send({
                kind: "CORRECT_SCORE",
                judgeSlotId: selectedSheet.judgeSlotId,
                passageId: selectedSheet.passageId,
                patch:
                  part === "n1"
                    ? {
                        op: "SET_PHRASE_SCORE",
                        phraseIndex,
                        criterionId,
                        value: scoreValue,
                      }
                    : { op: "SET_ARTISTIC", criterionId, value: scoreValue },
                reason,
              }).then(() => setReason(""));
            }}
          >
            Appliquer la correction
          </Button>
        </div>
      )}
      {state.corrections.length > 0 && (
        <p className="correction-count">
          ● {state.corrections.length} correction
          {state.corrections.length > 1 ? "s" : ""} tracée
          {state.corrections.length > 1 ? "s" : ""}
        </p>
      )}
    </section>
  );
}

interface AuditEvent {
  atMs: number;
  revision: number;
  role: string;
  slotId: string | null;
  cmd: { kind: string; reason?: string; [key: string]: unknown };
}

const auditLabels: Record<string, string> = {
  CORRECT_SCORE: "Correction d’une note",
  CREATE_COMPETITION: "Création de la compétition",
  LOAD_COMPETITION: "Chargement de la compétition",
  PUBLISH_RESULT: "Publication sur l’écran public",
  SET_COMPETITOR_STATUS: "Changement de statut",
  START_DEMO: "Démarrage du mode démo",
  EXIT_DEMO: "Sortie du mode démo",
  VALIDATE_SCORESHEET: "Validation d’une feuille",
  PROPOSE_CARD: "Proposition d’un carton",
  RESOLVE_PROPOSAL: "Décision du président",
};

function AuditPanel({ state }: { state: CompetitionState }): React.JSX.Element {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [role, setRole] = useState("all");
  const [kind, setKind] = useState("all");
  const [query, setQuery] = useState("");
  useEffect(() => {
    void fetch("/api/audit")
      .then((response) => response.json())
      .then((value: AuditEvent[]) => setEvents(value));
  }, [state.revision]);
  const kinds = [...new Set(events.map((event) => event.cmd.kind))].sort();
  const filtered = events.filter((event) => {
    const text =
      `${auditLabels[event.cmd.kind] ?? event.cmd.kind} ${event.cmd.reason ?? ""} ${JSON.stringify(event.cmd)}`.toLocaleLowerCase(
        "fr",
      );
    return (
      (role === "all" || event.role === role) &&
      (kind === "all" || event.cmd.kind === kind) &&
      text.includes(query.toLocaleLowerCase("fr"))
    );
  });
  return (
    <Panel
      title="Journal d’audit"
      description="Historique chronologique, append-only, de toutes les décisions acceptées."
    >
      <div className="audit-filters">
        <Field label="Rôle">
          <select
            value={role}
            onChange={(event) => setRole(event.target.value)}
          >
            <option value="all">Tous les rôles</option>
            <option value="table">Table</option>
            <option value="judge">Juge</option>
            <option value="president">Président</option>
          </select>
        </Field>
        <Field label="Type d’action">
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          >
            <option value="all">Toutes les actions</option>
            {kinds.map((value) => (
              <option key={value} value={value}>
                {auditLabels[value] ?? value}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Rechercher">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Motif, action…"
          />
        </Field>
      </div>
      <div className="results-table audit-table">
        <table>
          <thead>
            <tr>
              <th>Horodatage</th>
              <th>Rôle</th>
              <th>Action</th>
              <th>Détail</th>
            </tr>
          </thead>
          <tbody>
            {[...filtered].reverse().map((event) => (
              <tr key={`${event.revision}-${event.atMs}`}>
                <td>{new Date(event.atMs).toLocaleString("fr-FR")}</td>
                <td>
                  {event.role === "table"
                    ? "Table"
                    : event.role === "president"
                      ? "Président"
                      : `Juge${event.slotId ? ` · ${event.slotId}` : ""}`}
                </td>
                <td>{auditLabels[event.cmd.kind] ?? event.cmd.kind}</td>
                <td>
                  {event.cmd.reason ??
                    ("customLabel" in event.cmd
                      ? String(event.cmd.customLabel)
                      : `Révision ${event.revision}`)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function ExportsPanel({
  state,
}: {
  state: CompetitionState;
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  const meta = state.info.exportMeta ?? {};
  const entities = state.info.mode === "kata" ? state.competitors : state.teams;
  const cards = [
    [
      ".fff Windows",
      "/api/export/fff?encoding=win",
      "Compatible BellePoule en Windows-1252",
    ],
    [
      ".fff UTF-8",
      "/api/export/fff?encoding=utf8",
      "Classement FFE en UTF-8 sans BOM",
    ],
    ["XML FFE", "/api/export/xml-ffe", "CompetitionIndividuelle, ISO-8859-1"],
    ["Classeur .xlsx", "/api/export/xlsx", "Classement et détail par juge"],
    [
      "PDF classement",
      "/api/export/pdf/ranking",
      "Classement A4 prêt à imprimer",
    ],
    [
      "PDF feuilles vierges",
      "/api/export/pdf/score-sheets",
      "Mode dégradé généré depuis le règlement",
    ],
    [
      "JSON classement national",
      "/api/export/json-national",
      "Échange fédéral structuré",
    ],
  ];
  return (
    <Panel
      title="Exports"
      description="Téléchargez un instantané valide, même pendant la compétition."
    >
      <form
        className="export-meta"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void send({
            kind: "UPDATE_COMPETITION",
            exportMeta: {
              qualificative: data.get("qualificative") === "on",
              lieu: String(data.get("lieu") ?? ""),
              ligueOrganisatrice: String(data.get("ligueOrganisatrice") ?? ""),
              idExtranetFfe: String(data.get("idExtranetFfe") ?? ""),
              dtReferentAsl: String(data.get("dtReferentAsl") ?? ""),
              sexe: String(data.get("sexe") ?? "mixte") as "mixte" | "H" | "F",
              titreLong: String(data.get("titreLong") ?? ""),
              xmlWeaponCode: String(data.get("xmlWeaponCode") ?? "SL"),
              fffStatusCodes: {
                ranked: String(data.get("fffStatusRanked") ?? "t"),
                unranked: String(data.get("fffStatusUnranked") ?? "p"),
              },
              xmlStatusCodes: {
                ranked: String(data.get("xmlStatusRanked") ?? "Q"),
                unranked: String(data.get("xmlStatusUnranked") ?? "A"),
                withdrawn: String(data.get("xmlStatusWithdrawn") ?? "A"),
                forfeit: String(data.get("xmlStatusForfeit") ?? "F"),
                eliminated: String(data.get("xmlStatusEliminated") ?? "E"),
              },
              fffOmitEliminated: data.get("fffOmitEliminated") === "on",
            },
          });
        }}
      >
        <h3>Métadonnées fédérales</h3>
        <div className="form-grid">
          <Field label="Titre long">
            <input
              name="titreLong"
              defaultValue={meta.titreLong ?? state.info.name}
            />
          </Field>
          <Field label="Lieu">
            <input name="lieu" defaultValue={meta.lieu ?? ""} />
          </Field>
          <Field label="Ligue organisatrice">
            <input
              name="ligueOrganisatrice"
              defaultValue={meta.ligueOrganisatrice ?? ""}
            />
          </Field>
          <Field label="Identifiant extranet FFE">
            <input
              name="idExtranetFfe"
              defaultValue={meta.idExtranetFfe ?? ""}
            />
          </Field>
          <Field label="DT référent ASL">
            <input
              name="dtReferentAsl"
              defaultValue={meta.dtReferentAsl ?? ""}
            />
          </Field>
          <Field label="Sexe de l’épreuve">
            <select name="sexe" defaultValue={meta.sexe ?? "mixte"}>
              <option value="mixte">Mixte</option>
              <option value="H">Hommes</option>
              <option value="F">Femmes</option>
            </select>
          </Field>
          <Field label="Code arme XML">
            <input
              name="xmlWeaponCode"
              defaultValue={meta.xmlWeaponCode ?? "SL"}
            />
          </Field>
        </div>
        <label className="check-field">
          <input
            name="qualificative"
            type="checkbox"
            defaultChecked={meta.qualificative}
          />{" "}
          Compétition qualificative
        </label>
        <details className="export-mapping">
          <summary>Correspondance des statuts FFE</summary>
          <p>
            Ces codes sont enregistrés avec la compétition et appliqués aux
            fichiers .fff et XML.
          </p>
          <div className="form-grid">
            <Field label=".fff classé">
              <input
                name="fffStatusRanked"
                defaultValue={meta.fffStatusCodes?.ranked ?? "t"}
              />
            </Field>
            <Field label=".fff non classé">
              <input
                name="fffStatusUnranked"
                defaultValue={meta.fffStatusCodes?.unranked ?? "p"}
              />
            </Field>
            <Field label="XML classé">
              <input
                name="xmlStatusRanked"
                defaultValue={meta.xmlStatusCodes?.ranked ?? "Q"}
              />
            </Field>
            <Field label="XML non classé">
              <input
                name="xmlStatusUnranked"
                defaultValue={meta.xmlStatusCodes?.unranked ?? "A"}
              />
            </Field>
            <Field label="XML abandon">
              <input
                name="xmlStatusWithdrawn"
                defaultValue={meta.xmlStatusCodes?.withdrawn ?? "A"}
              />
            </Field>
            <Field label="XML forfait">
              <input
                name="xmlStatusForfeit"
                defaultValue={meta.xmlStatusCodes?.forfeit ?? "F"}
              />
            </Field>
            <Field label="XML éliminé">
              <input
                name="xmlStatusEliminated"
                defaultValue={meta.xmlStatusCodes?.eliminated ?? "E"}
              />
            </Field>
          </div>
          <label className="check-field">
            <input
              name="fffOmitEliminated"
              type="checkbox"
              defaultChecked={meta.fffOmitEliminated ?? true}
            />{" "}
            Omettre les éliminés du fichier .fff
          </label>
        </details>
        <Button type="submit">Enregistrer les métadonnées</Button>
      </form>
      <div className="export-grid">
        {cards.map(([title, href, description]) => (
          <article className="export-card" key={href}>
            <h3>{title}</h3>
            <p>{description}</p>
            <a className="button button--primary" href={href}>
              Exporter…
            </a>
          </article>
        ))}
        <article className="export-card">
          <h3>PDF fiche compétiteur</h3>
          <p>Note finale et détail de chaque juge.</p>
          <select
            aria-label="Compétiteur pour la fiche"
            onChange={(event) => {
              if (event.target.value)
                window.location.href = `/api/export/pdf/competitor/${event.target.value}`;
            }}
            defaultValue=""
          >
            <option value="" disabled>
              Choisir…
            </option>
            {entities.map((entity) => (
              <option value={entity.id} key={entity.id}>
                {entityName(state, entity.id)}
              </option>
            ))}
          </select>
        </article>
      </div>
    </Panel>
  );
}

interface PairingMetadata {
  accessCode: string;
  lanIp: string;
  port: number;
  url: string;
}

function PairingPanel({
  state,
}: {
  state: CompetitionState;
}): React.JSX.Element {
  const send = useTableConnection((value) => value.send);
  const accessCode = useTableConnection((value) => value.accessCode);
  const [metadata, setMetadata] = useState<PairingMetadata | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([
      fetch("/api/qr?format=json", { cache: "no-store" }).then(
        (response) => response.json() as Promise<PairingMetadata>,
      ),
      fetch("/api/health?selftest=1", { cache: "no-store" }).then(
        (response) =>
          response.json() as Promise<{
            selfTest?: { error?: string; reachable: boolean };
          }>,
      ),
    ]).then(([nextMetadata, health]) => {
      setMetadata(nextMetadata);
      setNetworkError(
        health.selfTest?.reachable === false
          ? (health.selfTest.error ??
              "Le poste est injoignable sur le réseau local.")
          : null,
      );
    });
  }, [accessCode]);

  const plainUrl = metadata
    ? `http://${metadata.lanIp}:${metadata.port}/j`
    : "Chargement de l’adresse…";
  return (
    <Panel
      title="Appairage des tablettes"
      description="Faites scanner le QR code, puis vérifiez que chaque membre du jury apparaît connecté."
    >
      {networkError && (
        <div className="network-warning" role="alert">
          <strong>Le poste ne répond pas sur son adresse réseau.</strong>
          <p>{networkError}</p>
          <a href="/help/network">Ouvrir l’aide pare-feu et Wi-Fi</a>
        </div>
      )}
      <div className="pairing-screen">
        <div className="pairing-qr-card">
          <img
            alt="QR code pour rejoindre la compétition"
            height="480"
            src={`/api/qr?code=${encodeURIComponent(accessCode ?? "")}`}
            width="480"
          />
          <p className="pairing-url">{plainUrl}</p>
          <p
            className="pairing-code"
            aria-label={`Code d’accès ${accessCode ?? ""}`}
          >
            {accessCode ?? metadata?.accessCode ?? "……"}
          </p>
          <Button
            onClick={() => {
              if (
                !window.confirm(
                  "Régénérer le code ? Les tablettes déjà appairées restent connectées.",
                )
              )
                return;
              void send({ kind: "REGENERATE_ACCESS_CODE" });
            }}
          >
            Régénérer le code
          </Button>
        </div>
        <section className="pairing-slots" aria-label="État des places du jury">
          <h3>Places du jury</h3>
          {state.slots.map((slot) => {
            const label =
              slot.slotId === "president"
                ? "Président"
                : `Juge ${slot.slotId.split("-")[1]}`;
            const status = !slot.claimed
              ? "Libre"
              : slot.connected
                ? `Pris · ${slot.displayName ?? label}`
                : `Pris · hors ligne${slot.lastSeenMs ? ` depuis ${Math.max(1, Math.round((Date.now() - slot.lastSeenMs) / 60_000))} min` : ""}`;
            return (
              <div
                className={`pairing-slot ${!slot.claimed ? "free" : slot.connected ? "online" : "offline"}`}
                key={slot.slotId}
              >
                <span>
                  <strong>{label}</strong>
                  <small>{status}</small>
                </span>
                {slot.claimed && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      if (!window.confirm(`Libérer la place « ${label} » ?`))
                        return;
                      void send({ kind: "FREE_SLOT", slotId: slot.slotId });
                    }}
                  >
                    Libérer
                  </Button>
                )}
              </div>
            );
          })}
        </section>
      </div>
    </Panel>
  );
}

function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <section className="panel">
      <header className="panel-header">
        <p className="eyebrow">Table de marque</p>
        <h2>{title}</h2>
        <p>{description}</p>
      </header>
      {children}
    </section>
  );
}

function AppShell({ state }: { state: CompetitionState }): React.JSX.Element {
  const [view, setView] = useState<View>(
    state.info.status === "setup" ? "competition" : "conduct",
  );
  const connected = useTableConnection((value) => value.connected);
  const lastSavedAt = useTableConnection((value) => value.lastSavedAt);
  const error = useTableConnection((value) => value.error);
  const accessCode = useTableConnection((value) => value.accessCode);
  const phase =
    view === "conduct" ? "conduct" : view === "results" ? "results" : "setup";
  return (
    <div className="app-shell">
      {state.info.demo && (
        <div className="demo-banner">
          Mode démo — aucune donnée officielle
          <Button
            variant="ghost"
            onClick={() =>
              void useTableConnection.getState().send({ kind: "EXIT_DEMO" })
            }
          >
            Quitter la démo
          </Button>
        </div>
      )}
      <header className="topbar">
        <div>
          <p className="product-name" data-testid="foundation-title">
            Kata · Chorégraphie
          </p>
          <strong>{state.info.name}</strong>
        </div>
        <div className="competition-meta">
          <span>{formatMode(state.info.mode)}</span>
          <span>{state.info.category}</span>
          <span className={connected ? "connection ok" : "connection lost"}>
            {connected ? "Serveur connecté" : "Reconnexion…"}
          </span>
          <span>
            {lastSavedAt ? "Enregistré" : `Code ${accessCode ?? "…"}`}
          </span>
        </div>
      </header>
      <nav className="phase-stepper" aria-label="Phases">
        <button
          className={phase === "setup" ? "active" : "done"}
          onClick={() => setView("competition")}
        >
          <span>1</span> Préparation
        </button>
        <button
          className={
            phase === "conduct" ? "active" : phase === "results" ? "done" : ""
          }
          onClick={() => setView("conduct")}
          disabled={!state.passages.length}
        >
          <span>2</span> Conduite
        </button>
        <button
          className={phase === "results" ? "active" : ""}
          onClick={() => setView("results")}
        >
          <span>3</span> Résultats
        </button>
      </nav>
      <div className="workspace">
        <nav className="side-nav">
          <p>Préparation</p>
          <button
            className={view === "competition" ? "active" : ""}
            onClick={() => setView("competition")}
          >
            Compétition
          </button>
          <button
            className={view === "profiles" ? "active" : ""}
            onClick={() => setView("profiles")}
          >
            Règlements
          </button>
          <button
            className={view === "participants" ? "active" : ""}
            onClick={() => setView("participants")}
          >
            Participants{" "}
            <span>
              {state.info.mode === "kata"
                ? state.competitors.length
                : state.teams.length}
            </span>
          </button>
          <button
            className={view === "orders" ? "active" : ""}
            onClick={() => setView("orders")}
          >
            Ordres de passage
          </button>
          <p>Jour J</p>
          <button
            className={view === "pairing" ? "active" : ""}
            onClick={() => setView("pairing")}
          >
            Appairage
          </button>
          <button
            className={view === "conduct" ? "active" : ""}
            onClick={() => setView("conduct")}
          >
            Conduite
          </button>
          <button
            className={view === "results" ? "active" : ""}
            onClick={() => setView("results")}
          >
            Résultats
          </button>
          <button
            className={view === "audit" ? "active" : ""}
            onClick={() => setView("audit")}
          >
            Journal d’audit
          </button>
          <button
            className={view === "exports" ? "active" : ""}
            onClick={() => setView("exports")}
          >
            Exports
          </button>
        </nav>
        <main className="main-content">
          {error && <div className="global-error">{error}</div>}
          {view === "competition" && <CompetitionPanel state={state} />}
          {view === "profiles" && <ProfilesPanel state={state} />}
          {view === "participants" && <ParticipantsPanel state={state} />}
          {view === "orders" && <OrdersPanel state={state} />}
          {view === "pairing" && <PairingPanel state={state} />}
          {view === "conduct" && <ConductPanel state={state} />}
          {view === "results" && <ResultsPanel state={state} />}
          {view === "audit" && <AuditPanel state={state} />}
          {view === "exports" && <ExportsPanel state={state} />}
        </main>
      </div>
      <footer className="status-footer">
        <span>Serveur local · port {window.location.port || "8420"}</span>
        <div className="jury-presence" aria-label="Présence du jury">
          {state.slots.map((slot) => (
            <span
              className={
                slot.connected
                  ? "presence-chip online"
                  : "presence-chip offline"
              }
              key={slot.slotId}
            >
              <i />
              {slot.slotId === "president"
                ? "Président"
                : `Juge ${slot.slotId.split("-")[1]}`}
              {slot.displayName && slot.displayName !== slot.slotId
                ? ` · ${slot.displayName}`
                : ""}
            </span>
          ))}
        </div>
        <span>Révision {state.revision}</span>
      </footer>
    </div>
  );
}

export function TableApp(): React.JSX.Element {
  const start = useTableConnection((value) => value.start);
  const state = useTableConnection((value) => value.state);
  const [creating, setCreating] = useState(false);
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    start();
  }, [start]);
  if (state && entered) return <AppShell state={state} />;
  return creating ? (
    <NewCompetition
      onCancel={() => setCreating(false)}
      onCreated={() => {
        setCreating(false);
        setEntered(true);
      }}
    />
  ) : (
    <Home onNew={() => setCreating(true)} onResume={() => setEntered(true)} />
  );
}
