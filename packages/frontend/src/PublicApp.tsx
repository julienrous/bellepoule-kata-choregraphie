import {
  computeCompetitionRanking,
  formatScore,
  type CompetitionState,
} from "@kcsl/shared";
import { useEffect, useMemo, useRef, useState } from "react";

import { usePublicConnection } from "./lib/public-client";

function entity(state: CompetitionState, id: string) {
  return state.info.mode === "kata"
    ? state.competitors.find((candidate) => candidate.id === id)
    : state.teams.find((candidate) => candidate.id === id);
}

function nameOf(state: CompetitionState, id: string): string {
  const found = entity(state, id);
  if (!found) return "";
  return "lastName" in found
    ? `${found.lastName} ${found.firstName}`
    : found.name;
}

function statusLabel(status: string): string {
  return status === "eliminated"
    ? "Éliminé"
    : status === "forfeit"
      ? "Forfait"
      : status === "withdrawn"
        ? "Abandon"
        : "Classé";
}

export function PublicApp(): React.JSX.Element {
  const start = usePublicConnection((value) => value.start);
  const connected = usePublicConnection((value) => value.connected);
  const state = usePublicConnection((value) => value.state);
  const seen = useRef(new Set<string>());
  const [revealedPassage, setRevealedPassage] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  useEffect(() => start(), [start]);
  useEffect(() => {
    if (!state) return;
    const fresh = state.publicDisplay.publishedPassageIds.filter(
      (id) => !seen.current.has(id),
    );
    for (const id of state.publicDisplay.publishedPassageIds)
      seen.current.add(id);
    if (fresh.length > 0) {
      const latest = fresh.at(-1)!;
      setRevealedPassage(null);
      window.requestAnimationFrame(() => setRevealedPassage(latest));
    }
  }, [state]);
  const publishedEntities = useMemo(
    () =>
      new Set(
        state?.passages
          .filter(({ id }) =>
            state.publicDisplay.publishedPassageIds.includes(id),
          )
          .map(({ entityId }) => entityId) ?? [],
      ),
    [state],
  );
  const ranking = useMemo(
    () =>
      state
        ? computeCompetitionRanking(state).filter(({ entityId }) =>
            publishedEntities.has(entityId),
          )
        : [],
    [publishedEntities, state],
  );
  const pages = Math.max(1, Math.ceil(ranking.length / 10));
  useEffect(() => {
    if (pages <= 1) return;
    const timer = window.setInterval(
      () => setPage((current) => (current + 1) % pages),
      8_000,
    );
    return () => window.clearInterval(timer);
  }, [pages]);

  if (!state) {
    return (
      <main className="public-shell public-empty">
        <p>Kata · Chorégraphie</p>
        <h1>Écran public</h1>
        <p>
          {connected
            ? "En attente de la compétition"
            : "Connexion au poste d’arbitrage…"}
        </p>
      </main>
    );
  }
  const passage =
    state.passages.find(({ id }) => id === state.conduct.currentPassageId) ??
    state.passages.find(({ status }) => status === "pending") ??
    state.passages.at(-1);
  const currentEntity = passage ? entity(state, passage.entityId) : null;
  const published = passage
    ? state.publicDisplay.publishedPassageIds.includes(passage.id)
    : false;
  const ranked = passage
    ? ranking.find(({ entityId }) => entityId === passage.entityId)
    : null;
  const shownRanking = ranking.slice(page * 10, page * 10 + 10);
  return (
    <main className="public-shell">
      {state.info.demo && (
        <div className="demo-banner">Mode démo — aucune donnée officielle</div>
      )}
      <div className={`public-connection ${connected ? "online" : "offline"}`}>
        {connected
          ? "Poste d’arbitrage connecté"
          : "Hors ligne — reconnexion en cours"}
      </div>
      <section className="public-current">
        {!passage ? (
          <>
            <p className="public-kicker">{state.info.name}</p>
            <h1>En attente du premier passage</h1>
          </>
        ) : (
          <>
            <p className="public-kicker">
              {passage.status === "pending"
                ? "Prochain passage"
                : "Passage en cours"}
            </p>
            <h1>{nameOf(state, passage.entityId)}</h1>
            <p className="public-subtitle">
              {currentEntity?.club ?? ""} · {state.info.category}
            </p>
            <span className={`public-run ${passage.run}`}>
              {passage.run === "run1" ? "1er passage" : "2e passage"}
            </span>
            {published &&
              ranked?.finalScore !== null &&
              ranked?.finalScore !== undefined &&
              state.rulesProfile && (
                <div
                  className={`score-reveal ${revealedPassage === passage.id ? "is-revealing" : ""}`}
                  data-passage-id={passage.id}
                >
                  <p>Note finale</p>
                  <div className="score-rule" />
                  <strong
                    aria-label={`${formatScore(ranked.finalScore, state.rulesProfile.rounding)} sur 20`}
                  >
                    {`${formatScore(ranked.finalScore, state.rulesProfile.rounding)} / 20`
                      .split("")
                      .map((character, index) => (
                        <span
                          key={`${character}-${index}`}
                          style={
                            {
                              "--character-index": index,
                            } as React.CSSProperties
                          }
                        >
                          {character === " " ? "\u00a0" : character}
                        </span>
                      ))}
                  </strong>
                </div>
              )}
          </>
        )}
      </section>
      <section className="public-ranking">
        <div className="public-ranking-title">
          <h2>Classement live</h2>
          {pages > 1 && (
            <span>
              Page {page + 1} / {pages}
            </span>
          )}
        </div>
        {shownRanking.length === 0 ? (
          <p>Classement disponible après les premiers passages</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Rang</th>
                <th>Nom</th>
                <th>Club</th>
                <th>Note finale</th>
              </tr>
            </thead>
            <tbody>
              {shownRanking.map((entry) => {
                const found = entity(state, entry.entityId);
                return (
                  <tr key={entry.entityId}>
                    <td>{entry.rank ?? "—"}</td>
                    <td>{nameOf(state, entry.entityId)}</td>
                    <td>{found?.club ?? ""}</td>
                    <td>
                      {entry.finalScore !== null && state.rulesProfile ? (
                        formatScore(
                          entry.finalScore,
                          state.rulesProfile.rounding,
                        )
                      ) : (
                        <span
                          className={
                            entry.status === "eliminated"
                              ? "status-eliminated"
                              : ""
                          }
                        >
                          {statusLabel(entry.status)}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
