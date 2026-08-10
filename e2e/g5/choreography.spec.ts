import {
  CHOREO_2025_2026_PROFILE,
  type ChoreoJudgeSheet,
  type Command,
  type CompetitionState,
  type Role,
  type ServerMessage,
  type Team,
} from "@kcsl/shared";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import WebSocket, { type RawData } from "ws";

import {
  alphaChoreoSheets,
  alphaDeclaredPhrases,
  betaChoreoSheets,
  betaDeclaredPhrases,
} from "../../packages/shared/tests/fixtures/canonical";

test.use({ viewport: { width: 1440, height: 960 } });

class ProtocolClient {
  public state: CompetitionState | null = null;
  private readonly pending = new Map<
    string,
    {
      ackRevision: number | null;
      resolve: () => void;
      reject: (error: Error) => void;
    }
  >();
  private constructor(private readonly socket: WebSocket) {
    socket.on("message", (raw) => {
      const message = JSON.parse(raw.toString()) as ServerMessage;
      if (message.type === "WELCOME" || message.type === "STATE") {
        this.state = message.state;
        this.settle();
      } else if (message.type === "ACK") {
        const pending = this.pending.get(message.cmdId);
        if (pending) pending.ackRevision = message.revision;
        this.settle();
      } else if (message.type === "ERROR" && message.cmdId) {
        this.pending.get(message.cmdId)?.reject(new Error(message.message));
        this.pending.delete(message.cmdId);
      }
    });
  }
  private settle(): void {
    for (const [id, pending] of this.pending) {
      if (
        pending.ackRevision !== null &&
        (this.state?.revision ?? -1) >= pending.ackRevision
      ) {
        pending.resolve();
        this.pending.delete(id);
      }
    }
  }
  static async connect(
    role: Role,
    accessCode?: string,
  ): Promise<ProtocolClient> {
    const socket = new WebSocket("ws://127.0.0.1:8420/ws");
    const client = new ProtocolClient(socket);
    await new Promise<void>((resolveOpen, reject) => {
      socket.once("error", reject);
      const listener = (raw: RawData): void => {
        const message = JSON.parse(raw.toString()) as ServerMessage;
        if (message.type === "WELCOME") {
          socket.off("message", listener);
          resolveOpen();
        }
      };
      socket.on("message", listener);
      socket.once("open", () =>
        socket.send(
          JSON.stringify({
            type: "HELLO",
            protocolVersion: 1,
            role,
            ...(accessCode ? { accessCode } : {}),
          }),
        ),
      );
    });
    return client;
  }
  async command(command: Command): Promise<void> {
    const cmdId = randomUUID();
    await new Promise<void>((resolveCommand, reject) => {
      this.pending.set(cmdId, {
        ackRevision: null,
        resolve: resolveCommand,
        reject,
      });
      this.socket.send(JSON.stringify({ type: "CMD", cmdId, cmd: command }));
    });
  }
  close(): void {
    this.socket.close();
  }
}

async function pair(
  browser: Browser,
  accessCode: string,
  path: "/j" | "/president",
  name: string,
  judgeNumber = 1,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:8420",
    hasTouch: true,
    viewport: { width: 768, height: 1024 },
  });
  const page = await context.newPage();
  await page.goto(`${path}?code=${accessCode}`);
  await page.getByLabel("Votre prénom (facultatif)").fill(name);
  await page
    .getByRole("button", {
      name:
        path === "/president"
          ? /Président.*Disponible/
          : new RegExp(`Juge ${judgeNumber}.*Disponible`),
    })
    .click();
  return { context, page };
}

test("G5-E2E-01/03/04 conduit N1/N2, vote une pénalité chrono et calcule la moyenne tronquée", async ({
  browser,
  page: table,
}) => {
  await table.addInitScript(() => {
    Math.random = () => 0.5;
  });
  await table.goto("/table");
  await table.getByRole("button", { name: "Nouvelle compétition" }).click();
  await table
    .getByLabel("Nom de la compétition")
    .fill("Open Chorégraphie Phase 5");
  await table.getByLabel("Chorégraphie").check();
  await table.getByLabel("Niveau").selectOption("national");
  await table.getByLabel("Date").fill("2026-03-14");
  await table.getByLabel("Nombre de juges").fill("7");
  await table.getByRole("button", { name: "Créer la compétition" }).click();

  await table.getByRole("button", { name: "Règlements" }).click();
  await table
    .getByRole("button", { name: /Chorégraphie 2025-2026\s+Officiel/ })
    .click();
  await table
    .getByRole("button", { name: "Assigner à la compétition" })
    .click();
  await table.getByRole("button", { name: /Participants/ }).click();
  await table
    .locator('input[type="file"][accept=".csv"]')
    .setInputFiles(resolve("tests/fixtures/participants-choreo-duel.csv"));
  const alpha = table.locator("details").filter({ hasText: "Alpha" });
  await alpha.getByText("Alpha", { exact: true }).click();
  await alpha.getByLabel("Nombre de phrases").fill("2");
  await alpha.getByRole("button", { name: "Créer le projet" }).click();
  await expect(table.getByText("Phrase 2", { exact: true })).toBeVisible();

  await table.getByRole("button", { name: "Ordres de passage" }).click();
  await table.getByRole("button", { name: "Tirage au sort" }).click();
  await table.getByRole("button", { name: "Conduite", exact: true }).click();
  await expect(table.getByRole("button", { name: "2e passage" })).toHaveCount(
    0,
  );
  const qr = await table.request.get("/api/qr?format=json");
  const { accessCode } = (await qr.json()) as { accessCode: string };
  const names = ["Camille", "Maxime", "Claire", "Iris", "Nadir", "Paul", "Wei"];
  const judges = await Promise.all(
    names.map((name, index) =>
      pair(browser, accessCode, "/j", name, index + 1),
    ),
  );
  const president = await pair(browser, accessCode, "/president", "Solène");

  await table.getByRole("button", { name: "Lancer le passage" }).click();
  await expect(table.getByText("Performance", { exact: true })).toBeVisible();
  await expect(table.getByText("Opposition", { exact: true })).toBeVisible();
  await table.screenshot({
    path: "docs/gates/g5/table-double-timer.png",
    fullPage: true,
  });
  for (const judge of judges) {
    await judge.page.getByRole("button", { name: "Lancer la saisie" }).click();
    await judge.page.getByRole("button", { name: /Actions.*Bon.*3/ }).click();
    await judge.page
      .getByRole("button", { name: /Mouvements.*Correct.*2/ })
      .click();
    await judge.page
      .getByRole("button", { name: /Gestuelle.*Correct.*3/ })
      .click();
  }
  await judges[0]!.page.screenshot({
    path: "docs/gates/g5/judge-n1.png",
    fullPage: true,
  });
  await president.page
    .getByRole("button", { name: "Proposer un carton vert" })
    .click();
  await expect(judges[0]!.page.getByText("Vote en cours")).toBeVisible();
  await expect(judges[0]!.page.getByRole("dialog")).toHaveCount(0);
  await president.page.getByRole("button", { name: "Annuler le vote" }).click();
  await table.getByRole("button", { name: "Phrase suivante" }).click();
  for (const judge of judges) {
    await expect(judge.page.getByText("Phrase 2 en cours")).toBeVisible();
    await judge.page.getByRole("button", { name: "Phrase suivante" }).click();
    await judge.page.getByRole("button", { name: /Actions.*Bon.*3/ }).click();
    await judge.page
      .getByRole("button", { name: /Mouvements.*Correct.*2/ })
      .click();
    await judge.page
      .getByRole("button", { name: /Gestuelle.*Correct.*3/ })
      .click();
  }
  await table.getByRole("button", { name: "Terminer le passage" }).click();

  for (const judge of judges) {
    await judge.page.getByRole("button", { name: "Note artistique" }).click();
    const scales = judge.page.locator(".artistic-scale");
    for (let index = 0; index < 5; index += 1)
      await scales
        .nth(index)
        .getByRole("button", { name: "1", exact: true })
        .click();
    await judge.page.getByRole("button", { name: "Récapitulatif" }).click();
    await judge.page.getByRole("button", { name: "Valider mes notes" }).click();
  }
  await judges[0]!.page
    .getByRole("button", { name: "Corriger mes saisies" })
    .click();
  await judges[0]!.page.screenshot({
    path: "docs/gates/g5/judge-n2.png",
    fullPage: true,
  });

  await table.getByLabel("Performance mesurée (s)").fill("252");
  await table.getByLabel("Opposition mesurée (s)").fill("155");
  await table.getByRole("button", { name: "Enregistrer les temps" }).click();
  await expect(
    table.getByText("Dépassement 12 s → carton rouge ×2 (−2)"),
  ).toBeVisible();
  await table.getByRole("button", { name: "Proposer au jury" }).click();
  await president.page
    .getByRole("button", { name: "Soumettre au vote" })
    .click();
  await expect(judges[0]!.page.getByRole("dialog")).toBeVisible();
  await judges[6]!.context.setOffline(true);
  await expect(
    president.page.getByText(
      "Juge 7 hors ligne — son silence compte contre l’adoption",
    ),
  ).toBeVisible();
  await judges[0]!.page.screenshot({
    path: "docs/gates/g5/judge-vote.png",
    fullPage: true,
  });
  for (let index = 0; index < 5; index += 1)
    await judges[index]!.page.getByRole("button", {
      name: "Pour",
      exact: true,
    }).click();
  await judges[5]!.page
    .getByRole("button", { name: "Contre", exact: true })
    .click();
  await expect(president.page.getByText(/6\/7 exprimés/)).toBeVisible();
  await president.page.screenshot({
    path: "docs/gates/g5/president-vote.png",
    fullPage: true,
  });
  await president.page.getByRole("button", { name: "Clore le vote" }).click();
  await expect(
    president.page.getByRole("button", { name: "Valider", exact: true }),
  ).toBeVisible();
  await president.page
    .getByRole("button", { name: "Valider", exact: true })
    .click();
  await judges[6]!.context.setOffline(false);

  await table.getByRole("button", { name: "Résultats", exact: true }).click();
  await expect(
    table.getByText("Notes extrêmes exclues pour la moyenne tronquée."),
  ).toBeVisible();
  await expect(table.getByRole("row", { name: /Alpha/ })).toContainText(
    "15,80",
  );
  await table.screenshot({
    path: "docs/gates/g5/choreo-results.png",
    fullPage: true,
  });

  await Promise.all([
    ...judges.map(({ context }) => context.close()),
    president.context.close(),
  ]);
});

test("G5-E2E-01 produit le classement canonique Golf, Hotel, Beta, Alpha sur la surface résultats", async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  const table = await ProtocolClient.connect("table");
  await table.command({
    kind: "CREATE_COMPETITION",
    name: "Open Chorégraphie de Test canonique",
    mode: "choreo",
    category: "duel",
    date: "2026-03-14",
    level: "national",
    judgesCount: 7,
  });
  await table.command({
    kind: "ASSIGN_RULES_PROFILE",
    profile: CHOREO_2025_2026_PROFILE,
  });
  const team = (id: string, name: string): Team => ({
    id,
    name,
    club: `${name.toUpperCase()} SL`,
    status: "active",
    members: [
      {
        id: `${id}-1`,
        lastName: name.toUpperCase(),
        firstName: "Capitaine",
        license: null,
        role: "competitor",
        isCaptain: true,
      },
      {
        id: `${id}-2`,
        lastName: name.toUpperCase(),
        firstName: "Partenaire",
        license: null,
        role: "competitor",
        isCaptain: false,
      },
    ],
  });
  const ids = {
    alpha: "canonical-alpha",
    beta: "canonical-beta",
    golf: "canonical-golf",
    hotel: "canonical-hotel",
  };
  const declaredGolf = [1, 2, 3, 4].map((phraseIndex) => ({
    phraseIndex,
    classId: "advanced",
  }));
  const synthSheet = (
    judgeSlot: number,
    phrases: number[][],
    artistic: number[],
  ): ChoreoJudgeSheet => ({
    judgeSlot,
    validated: true,
    n1: phrases.map((values, index) => ({
      phraseIndex: index + 1,
      missed: false,
      values: {
        actions: values[0]!,
        movements: values[1]!,
        gesture: values[2]!,
      },
    })),
    n2: Object.fromEntries(
      ["story", "scenography", "stageSpace", "harmony", "acting"].map(
        (criterionId, index) => [criterionId, artistic[index]!],
      ),
    ),
  });
  const golfSheets = Array.from({ length: 7 }, (_, index) =>
    synthSheet(
      index + 1,
      Array.from({ length: 4 }, () => [3, 2, 3]),
      [1.5, 1.5, 1.5, 1.25, 1.25],
    ),
  );
  const hotelSheets = Array.from({ length: 7 }, (_, index) =>
    synthSheet(
      index + 1,
      [
        [3, 2, 3],
        [3, 2, 3],
        [2, 2, 3],
        [2, 2, 3],
      ],
      [1.75, 1.75, 1.5, 1.5, 1.5],
    ),
  );
  const inputs = [
    [ids.alpha, "Alpha", alphaDeclaredPhrases, alphaChoreoSheets],
    [ids.beta, "Beta", betaDeclaredPhrases, betaChoreoSheets],
    [ids.golf, "Golf", declaredGolf, golfSheets],
    [ids.hotel, "Hotel", declaredGolf, hotelSheets],
  ] as const;
  const fixture = structuredClone(table.state!);
  fixture.competitionId = "55555555-5555-4555-8555-555555555555";
  fixture.info.status = "finished";
  fixture.teams = [];
  fixture.choreoProjects = {};
  fixture.passages = [];
  fixture.scoresheets = [];
  fixture.runs.run1.status = "done";
  fixture.conduct.currentRun = null;
  const times = new Map([
    [ids.alpha, [252_000, 155_000]],
    [ids.beta, [228_000, 140_000]],
    [ids.golf, [200_000, 130_000]],
    [ids.hotel, [200_000, 130_000]],
  ]);
  for (const [order, [id, name, declared, sheets]] of inputs.entries()) {
    fixture.teams.push(team(id, name));
    fixture.choreoProjects[id] = {
      title: name,
      phrases: declared.map(({ phraseIndex, classId }) => ({
        index: phraseIndex - 1,
        label: `Phrase ${phraseIndex}`,
        classification: classId as "simple" | "complex" | "advanced",
      })),
      announcedPerformanceMs: null,
      announcedOppositionMs: null,
      notes: null,
    };
    const [performanceMs, oppositionMs] = times.get(id)!;
    const passageId = `p-run1-${id}`;
    fixture.passages.push({
      id: passageId,
      run: "run1",
      entityId: id,
      order,
      status: "done",
      startedAtMs: 1,
      endedAtMs: 2,
      recordedTimes: { durationMs: null, performanceMs, oppositionMs },
      timePenaltySuggestion: [],
    });
    fixture.scoresheets.push(
      ...sheets.map((sheet) => ({
        judgeSlotId: `judge-${sheet.judgeSlot}`,
        passageId,
        status: "validated" as const,
        validatedAtMs: 2,
        deductions: [],
        missedPasses: [],
        engagement: [],
        connections: [],
        phraseScores: sheet.n1.flatMap((phrase) =>
          Object.entries(phrase.values).map(([criterionId, value]) => ({
            phraseIndex: phrase.phraseIndex - 1,
            criterionId,
            value,
          })),
        ),
        missedPhrases: sheet.n1
          .filter(({ missed }) => missed)
          .map(({ phraseIndex }) => phraseIndex - 1),
        artistic: Object.entries(sheet.n2 ?? {}).map(
          ([criterionId, value]) => ({ criterionId, value }),
        ),
      })),
    );
  }
  fixture.penalties = [
    ["alpha-over", "red", "overDurationCard", 2, "table"],
    ["alpha-yellow", "yellow", "accidentalContact", 1, "table"],
    ["alpha-green", "green", "greenCard", 1, "vote"],
  ].map(([id, card, reasonCode, count, origin]) => ({
    id: String(id),
    kind: "card" as const,
    card: card as "red" | "yellow" | "green",
    penaltyId: null,
    entityId: ids.alpha,
    passageId: `p-run1-${ids.alpha}`,
    reasonCode: String(reasonCode),
    customLabel: null,
    customValue: null,
    count: Number(count),
    status: "validated" as const,
    origin: origin as "table" | "vote",
    proposedAtMs: 1,
    resolvedAtMs: 2,
    note: null,
  }));
  const ballots = (yes: number): Record<string, "for" | "against"> =>
    Object.fromEntries(
      Array.from({ length: 7 }, (_, index) => [
        `judge-${index + 1}`,
        index < yes ? "for" : "against",
      ]),
    );
  fixture.votes = [
    [
      "vote-over",
      { kind: "penalty" as const, proposalId: "alpha-over" },
      ballots(5),
    ],
    [
      "vote-yellow",
      { kind: "penalty" as const, proposalId: "alpha-yellow" },
      ballots(4),
    ],
    [
      "vote-green",
      {
        kind: "greenCard" as const,
        passageId: `p-run1-${ids.alpha}`,
      },
      ballots(5),
    ],
  ].map(([id, subject, voteBallots]) => ({
    id: String(id),
    subject,
    openedBy: "president" as const,
    openedAtMs: 1,
    electorate: Array.from({ length: 7 }, (_, index) => `judge-${index + 1}`),
    ballots: voteBallots as Record<string, "for" | "against">,
    status: "closed" as const,
    closedReason: "president" as const,
    result: "accepted" as const,
    closedAtMs: 2,
  }));
  const runtimeDirectory = resolve(tmpdir(), "kcsl-e2e-runtime-data");
  await mkdir(runtimeDirectory, { recursive: true });
  await writeFile(
    resolve(runtimeDirectory, `competition-${fixture.competitionId}.json`),
    JSON.stringify(fixture),
    "utf8",
  );
  await table.command({
    kind: "LOAD_COMPETITION",
    competitionId: fixture.competitionId,
  });

  await page.goto("/table");
  await page.getByRole("button", { name: "Reprendre" }).click();
  await page.getByRole("button", { name: "Résultats", exact: true }).click();
  await page.getByRole("button", { name: "Classement" }).click();
  await expect(page.getByRole("row", { name: /Golf/ })).toContainText("23,00");
  await expect(page.getByRole("row", { name: /Hotel/ })).toContainText("23,00");
  await expect(page.getByRole("row", { name: /Beta/ })).toContainText("21,92");
  await expect(page.getByRole("row", { name: /Alpha/ })).toContainText("21,82");
  await expect(page.getByRole("row", { name: /Golf/ })).toContainText(
    "Départage · 16,0 vs 15,0",
  );

  const nationalResponse = await request.get("/api/export/json-national");
  expect(nationalResponse.ok()).toBe(true);
  const national = (await nationalResponse.json()) as {
    resultats: Array<{
      nom: string;
      notes: {
        nfj: number[];
        nfj_eliminees: number[] | null;
        moyenne_nfj: number;
        penalites_totales: number;
        bonification: number;
        nfp: number;
      };
      departage: { critere: string; detail: string } | null;
    }>;
  };
  const alphaNational = national.resultats.find(({ nom }) => nom === "ALPHA")!;
  expect(alphaNational.notes.nfj).toHaveLength(7);
  expect(alphaNational.notes.nfj_eliminees).toEqual([27.5, 20.9]);
  expect(alphaNational.notes.moyenne_nfj).toBe(23.82);
  expect(alphaNational.notes.penalites_totales).toBe(-2.5);
  expect(alphaNational.notes.bonification).toBe(0.5);
  expect(alphaNational.notes.nfp).toBe(21.82);
  for (const name of ["GOLF", "HOTEL"])
    expect(
      national.resultats.find((entry) => entry.nom === name)?.departage,
    ).toEqual({
      critere: "componentScore:n1",
      detail: "16,0 vs 15,0",
    });

  table.close();
});
