import {
  KATA_2025_2026_PROFILE,
  computeCompetitionResults,
  nationalRankingExportSchema,
  type CompetitionState,
  type KataJudgeSheet,
  type PenaltyEntry,
  type Scoresheet,
} from "@kcsl/shared";
import ExcelJS from "exceljs";
import iconv from "iconv-lite";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import {
  createCompetitorPdf,
  createFffExport,
  createNationalJson,
  createRankingPdf,
  createScoreSheetsPdf,
  createXlsxExport,
  createXmlFfeExport,
} from "../src/exports.js";
import { startServer } from "../src/server.js";
import { ApplicationStore, type CommandError } from "../src/store.js";
import {
  durandKataSheets,
  martinKataSheets,
} from "../../shared/tests/fixtures/canonical.js";

const directories: string[] = [];
const originalTimeZone = process.env.TZ;

function protocolSheets(
  entityId: string,
  source: KataJudgeSheet[],
  profile: typeof KATA_2025_2026_PROFILE,
): Scoresheet[] {
  const deductions = profile.components.find(
    ({ kind }) => kind === "subtractive",
  );
  return source.flatMap((judge) => {
    const run1: Scoresheet = {
      judgeSlotId: `judge-${judge.judgeSlot}`,
      passageId: `p-run1-${entityId}`,
      status: "validated",
      validatedAtMs: 1,
      deductions: judge.run1!.cells.flatMap((cell) =>
        cell.passes.flatMap((pass) =>
          pass.deductions.map((entry, index) => ({
            id: `${entityId}-${judge.judgeSlot}-${cell.cellId}-${pass.passIndex}-${index}`,
            cellId: cell.cellId,
            passIndex: pass.passIndex - 1,
            criterionId: entry.deductionId,
            value:
              deductions?.kind === "subtractive"
                ? (deductions.deductions.find(
                    ({ id }) => id === entry.deductionId,
                  )?.value ?? 0)
                : 0,
            atMs: 1,
          })),
        ),
      ),
      missedPasses: judge.run1!.cells.flatMap((cell) =>
        cell.passes
          .filter(({ missed }) => missed)
          .map(({ passIndex }) => ({
            cellId: cell.cellId,
            passIndex: passIndex - 1,
          })),
      ),
      engagement: [],
      connections: [],
      phraseScores: [],
      missedPhrases: [],
      artistic: [],
    };
    const run2: Scoresheet = {
      judgeSlotId: `judge-${judge.judgeSlot}`,
      passageId: `p-run2-${entityId}`,
      status: "validated",
      validatedAtMs: 1,
      deductions: [],
      missedPasses: [],
      engagement: judge.run2!.cells.flatMap((cell) =>
        Object.entries(cell.values).map(([criterionId, value]) => ({
          cellId: cell.cellId,
          criterionId,
          value,
        })),
      ),
      connections: judge.run2!.connections.map(({ afterCellId, value }) => ({
        cellId: afterCellId,
        value: value ?? "not-evaluated",
      })),
      phraseScores: [],
      missedPhrases: [],
      artistic: [],
    };
    return [run1, run2];
  });
}

function penalty(
  id: string,
  entityId: string,
  kind: "fixed-penalty" | "card",
  definition: string,
): PenaltyEntry {
  return {
    id,
    kind,
    card:
      kind === "card" ? (definition === "lateCall" ? "yellow" : "red") : null,
    penaltyId: kind === "fixed-penalty" ? definition : null,
    entityId,
    passageId: null,
    reasonCode: kind === "card" ? definition : null,
    customLabel: null,
    customValue: null,
    count: 1,
    status: "validated",
    origin: "table",
    proposedAtMs: 1,
    resolvedAtMs: 1,
    note: null,
  };
}

function canonicalState(): CompetitionState {
  const profile = structuredClone(KATA_2025_2026_PROFILE);
  if (profile.units.kind === "fixedCells")
    profile.units.cells[1]!.passCount = 4;
  const martin = "martin";
  const durand = "durand";
  const bernard = "bernard";
  const passage = (run: "run1" | "run2", entityId: string, order: number) => ({
    id: `p-${run}-${entityId}`,
    run,
    entityId,
    order,
    status: "done" as const,
    startedAtMs: 1,
    endedAtMs: 2,
    recordedTimes: {
      durationMs: null,
      performanceMs: null,
      oppositionMs: null,
    },
    timePenaltySuggestion: [],
  });
  return {
    schemaVersion: 1,
    revision: 10,
    competitionId: "canonical-kata",
    info: {
      name: "Open Kata de Test",
      mode: "kata",
      category: "dulon",
      date: "2026-03-14",
      level: "national",
      judgesCount: 3,
      presidentScores: false,
      status: "finished",
      demo: false,
      exportMeta: {
        qualificative: true,
        lieu: "Paris",
        ligueOrganisatrice: "Ligue Île-de-France",
        idExtranetFfe: "24680",
        dtReferentAsl: "LEROY Sonia",
        sexe: "mixte",
        titreLong: "Open Kata de Test — National 2025-2026",
      },
    },
    rulesProfile: profile,
    competitors: [
      {
        id: martin,
        lastName: "MARTIN",
        firstName: "Léa",
        license: "010130025512",
        club: "PARIS ASL",
        ligue: "IDF",
        birthDate: "2001-09-03",
        sex: "F",
        nation: "FRA",
        status: "active",
      },
      {
        id: durand,
        lastName: "DURAND",
        firstName: "Hugo",
        license: "010130022073",
        club: "PARIS ASL",
        ligue: "IDF",
        birthDate: "1998-04-12",
        sex: "M",
        nation: "FRA",
        status: "active",
      },
      {
        id: bernard,
        lastName: "BERNARD",
        firstName: "Zoé",
        license: "010130027789",
        club: "PARIS ASL",
        ligue: "IDF",
        birthDate: "1995-01-21",
        sex: "F",
        nation: "FRA",
        status: "forfeit",
      },
    ],
    teams: [],
    cellOrders: Object.fromEntries(
      [martin, durand].map((id) => [
        id,
        ["cell1", "cell2", "cell3", "cell4", "cell5", "cell6"],
      ]),
    ),
    declaredConnections: {
      [martin]: ["cell1", "cell2", "cell3", "cell4", "cell5"],
      [durand]: [],
    },
    choreoProjects: {},
    runs: { run1: { status: "done" }, run2: { status: "done" } },
    passages: [
      passage("run1", martin, 1),
      passage("run1", durand, 2),
      passage("run2", martin, 1),
      passage("run2", durand, 2),
    ],
    conduct: {
      currentRun: null,
      currentPassageId: null,
      currentPhraseIndex: null,
      timers: {
        passage: {
          status: "idle",
          startedAtServerMs: null,
          accumulatedMs: 0,
          lastStoppedAtServerMs: null,
        },
        performance: {
          status: "idle",
          startedAtServerMs: null,
          accumulatedMs: 0,
          lastStoppedAtServerMs: null,
        },
        opposition: {
          status: "idle",
          startedAtServerMs: null,
          accumulatedMs: 0,
          lastStoppedAtServerMs: null,
        },
      },
    },
    scoresheets: [
      ...protocolSheets(martin, martinKataSheets, profile),
      ...protocolSheets(durand, durandKataSheets, profile),
    ],
    penalties: [
      penalty("martin-area", martin, "fixed-penalty", "areaExit"),
      penalty("martin-late", martin, "card", "lateCall"),
      penalty("durand-red", durand, "card", "missedGesture"),
    ],
    votes: [],
    corrections: [],
    slots: [1, 2, 3]
      .map((index) => ({
        slotId: `judge-${index}`,
        claimed: true,
        displayName: `Juge ${index}`,
        connected: true,
        lastSeenMs: 1,
      }))
      .concat([
        {
          slotId: "president",
          claimed: true,
          displayName: "Solène",
          connected: true,
          lastSeenMs: 1,
        },
      ]),
    publicDisplay: { publishedPassageIds: [] },
  };
}

afterEach(async () => {
  delete process.env.KCSL_TEST_NOW;
  if (originalTimeZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimeZone;
  await Promise.all(
    directories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("phase 6 exports and public comfort", () => {
  test("exports canonical kata data in WIN, UTF8, XML, XLSX, PDF and national JSON", async () => {
    process.env.TZ = "Europe/Paris";
    process.env.KCSL_TEST_NOW = "2026-03-14T18:30:00+01:00";
    const state = canonicalState();
    const results = computeCompetitionResults(state);
    expect(
      results.find(({ entityId }) => entityId === "durand")?.result?.finalScore,
    ).toBe(16.125);
    expect(
      results.find(({ entityId }) => entityId === "martin")?.result?.finalScore,
    ).toBe(16.0125);

    const win = createFffExport(state, "win");
    const utf8 = createFffExport(state, "utf8");
    expect(win.includes(Buffer.from([0xe9]))).toBe(true);
    expect(win.includes(Buffer.from([0xc3, 0xa9]))).toBe(false);
    expect(utf8.includes(Buffer.from([0xc3, 0xa9]))).toBe(true);
    const winText = iconv.decode(win, "windows-1252");
    expect(winText).toContain(
      "DURAND,Hugo,12/04/1998,M,FRA;,,;010130022073,IDF,PARIS ASL,1,16.13;1,t;",
    );
    expect(winText).toContain(
      "BERNARD,Zoé,21/01/1995,F,FRA;,,;010130027789,IDF,PARIS ASL,,;,p;",
    );
    expect(winText.replaceAll("\r\n", "")).not.toContain("\n");
    const eliminated = structuredClone(state);
    eliminated.competitors.find(({ id }) => id === "durand")!.status =
      "eliminated";
    expect(
      iconv.decode(createFffExport(eliminated, "win"), "windows-1252"),
    ).not.toContain("DURAND,Hugo");

    const xml = createXmlFfeExport(state);
    expect(xml.includes(Buffer.from([0xe9]))).toBe(true);
    const xmlText = iconv.decode(xml, "latin1");
    expect(xmlText).toContain('encoding="ISO-8859-1"');
    expect(xmlText).toContain("<!DOCTYPE BaseCompetitionIndividuelle>");
    expect(xmlText).toContain(
      'Nom="DURAND" Prenom="Hugo" DateNaissance="12.04.1998" Sexe="M" Nation="FRA" Licence="010130022073" Club="PARIS ASL" Ligue="IDF" Classement="1" Points="16.13" Statut="Q"',
    );
    expect(xmlText).toContain('Nom="BERNARD"');
    expect(xmlText).toContain('Statut="F"');

    const xlsx = await createXlsxExport(state);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(xlsx);
    expect(
      (
        workbook.getWorksheet("Classement")?.getRow(2).values as unknown[]
      ).slice(1),
    ).toEqual([1, "DURAND Hugo", "PARIS ASL", 16.125, "Classé"]);
    expect(
      workbook.getWorksheet("Détail par juge")?.getRow(2).getCell(3).value,
    ).toBe(69.375);
    const generatedExports = {
      fff_win: win,
      fff_utf8: utf8,
      xml,
      xlsx,
      pdf_ranking: createRankingPdf(state),
      pdf_score_sheets: createScoreSheetsPdf(state),
      pdf_competitor: createCompetitorPdf(state, "durand")!,
      json_national: Buffer.from(
        JSON.stringify(createNationalJson(state), null, 2),
      ),
    };
    const goldenHashes = JSON.parse(
      await readFile(resolve("tests/golden/phase6-sha256.json"), "utf8"),
    ) as Record<string, string>;
    expect(
      Object.fromEntries(
        Object.entries(generatedExports).map(([name, bytes]) => [
          name,
          createHash("sha256").update(bytes).digest("hex"),
        ]),
      ),
    ).toEqual(goldenHashes);

    for (const pdf of [
      createRankingPdf(state),
      createScoreSheetsPdf(state),
      createCompetitorPdf(state, "durand")!,
    ]) {
      expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
      expect(pdf.length).toBeGreaterThan(5_000);
    }
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const rankingPdf = await getDocument({
      data: new Uint8Array(createRankingPdf(state)),
    }).promise;
    const rankingText = (
      await (await rankingPdf.getPage(1)).getTextContent()
    ).items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    expect(rankingText).toContain("Classement");
    expect(rankingText).toContain("DURAND Hugo");
    expect(rankingText).toContain("16,13");
    expect(rankingText).toContain("Forfait");
    const sheetsPdf = await getDocument({
      data: new Uint8Array(createScoreSheetsPdf(state)),
    }).promise;
    expect(sheetsPdf.numPages).toBe(3);
    const sheetText = (
      await (await sheetsPdf.getPage(1)).getTextContent()
    ).items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    expect(sheetText).toContain("Cellule 1");
    expect(sheetText).toContain("Respect de l'action dans sa forme");
    expect(sheetText).toContain("Fluidité, rythme et intensité");
    expect(createCompetitorPdf(state, "unknown")).toBeNull();

    const national = createNationalJson(state) as {
      effectif_total: number;
      resultats: Array<Record<string, unknown>>;
    };
    expect(() => nationalRankingExportSchema.parse(national)).not.toThrow();
    expect(national.effectif_total).toBe(3);
    expect(national.resultats[0]).toEqual(
      expect.objectContaining({
        nom: "DURAND",
        rang: 1,
        note_finale: 16.125,
        note_finale_affichee: "16,13",
      }),
    );
    expect(
      (national.resultats[0]!["notes"] as { detail_juges: unknown[] })
        .detail_juges,
    ).toEqual([
      { slot: 1, technique: 69.375, engagement: 16.5 },
      { slot: 2, technique: 69.125, engagement: 17 },
      { slot: 3, technique: 68.875, engagement: 16 },
    ]);
    expect(national.resultats[0]!["penalites"]).toEqual([
      {
        type: "carton",
        couleur: "rouge",
        motif: "Oubli d'un geste imposé au sein d'une cellule",
        points: -1,
        vote: null,
      },
    ]);
  }, 15_000);

  test("serves export errors without a loaded competition and rejects unknown PDFs", async () => {
    const directory = await mkdtemp(resolve(tmpdir(), "kcsl-phase6-http-"));
    directories.push(directory);
    const server = await startServer({
      dataDirectory: directory,
      frontendMode: "test",
      startPort: 18_420,
      endPort: 18_430,
      host: "127.0.0.1",
    });
    try {
      for (const path of [
        "fff?encoding=win",
        "xml-ffe",
        "xlsx",
        "pdf/ranking",
        "pdf/score-sheets",
        "pdf/competitor/missing",
        "json-national",
      ]) {
        expect(
          (await fetch(`${server.origin}/api/export/${path}`)).status,
        ).toBe(409);
      }
      server.store.state = canonicalState();
      expect(
        (await fetch(`${server.origin}/api/export/fff?encoding=xxx`)).status,
      ).toBe(400);
      expect(
        (await fetch(`${server.origin}/api/export/pdf/unknown`)).status,
      ).toBe(404);
      expect(
        (await fetch(`${server.origin}/api/export/pdf/competitor/unknown`))
          .status,
      ).toBe(404);
    } finally {
      await server.close();
    }
  });

  test("G6-EXP-11 applique les codes d'export configurés par l'organisateur", () => {
    const state = canonicalState();
    state.info.exportMeta = {
      ...state.info.exportMeta,
      xmlWeaponCode: "LASER",
      fffStatusCodes: { ranked: "c", unranked: "n" },
      xmlStatusCodes: {
        ranked: "R",
        unranked: "N",
        withdrawn: "W",
        forfeit: "X",
        eliminated: "D",
      },
      fffOmitEliminated: false,
    };
    state.competitors.find(({ id }) => id === "durand")!.status = "eliminated";

    const fff = iconv.decode(createFffExport(state, "win"), "windows-1252");
    expect(fff).toContain("DURAND,Hugo");
    expect(fff).toContain("MARTIN,Léa");
    expect(fff).toContain(",c;");
    expect(fff).toContain(",n;");

    const xml = iconv.decode(createXmlFfeExport(state), "latin1");
    expect(xml).toContain('Arme="LASER"');
    expect(xml).toContain('Nom="DURAND"');
    expect(xml).toContain('Statut="D"');
    expect(xml).toContain('Statut="X"');
  });

  test("publishes only fully validated passages", async () => {
    const directory = await mkdtemp(resolve(tmpdir(), "kcsl-phase6-publish-"));
    directories.push(directory);
    const store = new ApplicationStore(directory);
    await store.initialize();
    store.state = canonicalState();
    store.state.publicDisplay.publishedPassageIds = [];
    store.state.scoresheets = store.state.scoresheets.filter(
      ({ passageId }) => passageId !== "p-run2-durand",
    );
    await expect(
      store.apply(
        { kind: "PUBLISH_RESULT", passageId: "p-run2-durand" },
        { cmdId: randomUUID(), role: "table", slotId: null },
      ),
    ).rejects.toEqual(
      expect.objectContaining<Partial<CommandError>>({ code: "BAD_STATE" }),
    );
    store.state.scoresheets.push(
      ...protocolSheets(
        "durand",
        durandKataSheets,
        store.state.rulesProfile as typeof KATA_2025_2026_PROFILE,
      ).filter(({ passageId }) => passageId === "p-run2-durand"),
    );
    await store.apply(
      { kind: "PUBLISH_RESULT", passageId: "p-run2-durand" },
      { cmdId: randomUUID(), role: "table", slotId: null },
    );
    expect(store.state.publicDisplay.publishedPassageIds).toEqual([
      "p-run2-durand",
    ]);
  });

  test("generates deterministic demos and restores the prior competition", async () => {
    const directory = await mkdtemp(resolve(tmpdir(), "kcsl-phase6-demo-"));
    directories.push(directory);
    const store = new ApplicationStore(directory);
    await store.initialize();
    const table = (cmd: Parameters<ApplicationStore["apply"]>[0]) =>
      store.apply(cmd, { cmdId: randomUUID(), role: "table", slotId: null });
    await table({
      kind: "CREATE_COMPETITION",
      name: "Officielle",
      mode: "kata",
      category: "dulon",
      date: "2026-03-14",
      level: "national",
      judgesCount: 3,
    });
    const officialId = store.state!.competitionId;
    await table({ kind: "START_DEMO", mode: "kata", seed: 42 });
    const firstOrder = store.state!.passages.map(({ entityId }) => entityId);
    expect(store.state!.info.demo).toBe(true);
    expect(store.state!.competitors).toHaveLength(8);
    await table({ kind: "EXIT_DEMO" });
    expect(store.state!.competitionId).toBe(officialId);
    await table({ kind: "START_DEMO", mode: "kata", seed: 42 });
    expect(store.state!.passages.map(({ entityId }) => entityId)).toEqual(
      firstOrder,
    );
    await table({ kind: "EXIT_DEMO" });
    await table({ kind: "START_DEMO", mode: "choreo", seed: 42 });
    expect(store.state!.teams).toHaveLength(4);
    expect(
      store.state!.teams.every(({ members }) => members.length === 2),
    ).toBe(true);
  });
});
