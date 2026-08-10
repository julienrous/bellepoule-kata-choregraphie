import {
  CHOREO_2025_2026_PROFILE,
  KATA_2025_2026_PROFILE,
  type CompetitionState,
} from "@kcsl/shared";

import type { ScenarioEnvironment } from "./scenario-environment.js";

export async function prepareKata(
  environment: ScenarioEnvironment,
  run: "run1" | "run2" = "run1",
): Promise<{ entityId: string; passageId: string; state: CompetitionState }> {
  await environment.apply(
    {
      kind: "CREATE_COMPETITION",
      name: "Scénario protocole",
      mode: "kata",
      category: "dulon",
      date: "2026-08-10",
      level: "regional",
      judgesCount: 3,
    },
    "setup-create",
  );
  await environment.apply(
    { kind: "ASSIGN_RULES_PROFILE", profile: KATA_2025_2026_PROFILE },
    "setup-profile",
  );
  const state = await environment.apply(
    {
      kind: "IMPORT_COMPETITORS",
      competitors: [
        {
          lastName: "MARTIN",
          firstName: "Alice",
          license: null,
          club: null,
          ligue: null,
          birthDate: null,
          sex: null,
          nation: "FRA",
        },
      ],
    },
    "setup-person",
  );
  const entityId = state!.competitors[0]!.id;
  await environment.apply(
    { kind: "SET_RUNNING_ORDER", run, entityIds: [entityId] },
    "setup-order",
  );
  await environment.apply({ kind: "START_RUN", run }, "setup-run");
  const passageId = `p-${run}-${entityId}`;
  const running = await environment.apply(
    { kind: "START_PASSAGE", passageId },
    "setup-passage",
  );
  return { entityId, passageId, state: running! };
}

export async function prepareChoreo(
  environment: ScenarioEnvironment,
): Promise<{ entityId: string; passageId: string; state: CompetitionState }> {
  await environment.apply(
    {
      kind: "CREATE_COMPETITION",
      name: "Vote chorégraphique",
      mode: "choreo",
      category: "duel",
      date: "2026-08-10",
      level: "regional",
      judgesCount: 5,
    },
    "setup-create",
  );
  await environment.apply(
    { kind: "ASSIGN_RULES_PROFILE", profile: CHOREO_2025_2026_PROFILE },
    "setup-profile",
  );
  const entityId = "team-alpha";
  await environment.apply(
    {
      kind: "UPSERT_TEAM",
      team: {
        id: entityId,
        name: "Alpha",
        club: "ASL",
        status: "active",
        members: [
          {
            id: "alpha-1",
            lastName: "A",
            firstName: "Un",
            license: null,
            role: "competitor",
            isCaptain: true,
          },
          {
            id: "alpha-2",
            lastName: "A",
            firstName: "Deux",
            license: null,
            role: "competitor",
            isCaptain: false,
          },
        ],
      },
    },
    "setup-team",
  );
  await environment.apply(
    {
      kind: "SET_CHOREO_PROJECT",
      teamId: entityId,
      project: {
        title: "Alpha",
        phrases: [{ index: 0, label: "Phrase 1", classification: "simple" }],
        announcedPerformanceMs: null,
        announcedOppositionMs: null,
        notes: null,
      },
    },
    "setup-project",
  );
  await environment.apply(
    { kind: "SET_RUNNING_ORDER", run: "run1", entityIds: [entityId] },
    "setup-order",
  );
  const passageId = `p-run1-${entityId}`;
  const state = environment.server.store.state!;
  state.passages.find(({ id }) => id === passageId)!.status = "done";
  return { entityId, passageId, state };
}
