import {
  computeCompetitionRanking,
  computeCompetitionResults,
  formatScore,
  nationalRankingExportSchema,
  type CompetitionState,
  type CompetitorResult,
  type EntityStatus,
  type RankingEntry,
} from "@kcsl/shared";
import ExcelJS from "exceljs";
import iconv from "iconv-lite";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";

interface ExportRow {
  entityId: string;
  name: string;
  club: string | null;
  rank: number | null;
  score: number | null;
  status: EntityStatus;
  ranking: RankingEntry | null;
  result: CompetitorResult | null;
}

const STATUS_LABELS: Record<EntityStatus, string> = {
  active: "En attente",
  eliminated: "Éliminé",
  forfeit: "Forfait",
  withdrawn: "Abandon",
};

function now(): Date {
  return new Date(process.env.KCSL_TEST_NOW ?? Date.now());
}

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

function frenchDate(value: string, separator = "/"): string {
  const [year = "", month = "", day = ""] = value.split("-");
  return `${day}${separator}${month}${separator}${year}`;
}

function scoreText(state: CompetitionState, value: number | null): string {
  return value === null || !state.rulesProfile
    ? ""
    : formatScore(value, state.rulesProfile.rounding);
}

function decimalScore(state: CompetitionState, value: number | null): string {
  return scoreText(state, value).replace(",", ".");
}

function exportRows(state: CompetitionState): ExportRow[] {
  const ranking = computeCompetitionRanking(state);
  const computed = new Map(
    computeCompetitionResults(state).map((entry) => [entry.entityId, entry]),
  );
  const byId = new Map(ranking.map((entry) => [entry.entityId, entry]));
  const entities = state.info.mode === "kata" ? state.competitors : state.teams;
  return entities
    .map((entity, inputIndex) => {
      const ranked = byId.get(entity.id) ?? null;
      const calculation = computed.get(entity.id);
      return {
        entityId: entity.id,
        name:
          "lastName" in entity
            ? `${entity.lastName} ${entity.firstName}`
            : entity.name,
        club: entity.club,
        rank: ranked?.rank ?? null,
        score: ranked?.finalScore ?? null,
        status: entity.status,
        ranking: ranked,
        result: calculation?.result ?? null,
        inputIndex,
      };
    })
    .sort(
      (left, right) =>
        (left.rank ?? Number.MAX_SAFE_INTEGER) -
          (right.rank ?? Number.MAX_SAFE_INTEGER) ||
        left.inputIndex - right.inputIndex,
    );
}

function membersForFfe(state: CompetitionState, row: ExportRow) {
  if (state.info.mode === "kata") {
    const competitor = state.competitors.find(({ id }) => id === row.entityId)!;
    return [competitor];
  }
  const team = state.teams.find(({ id }) => id === row.entityId)!;
  return team.members
    .filter(({ role }) => role === "competitor")
    .map((member) => ({
      ...member,
      birthDate: null,
      sex: null,
      nation: "FRA",
      club: team.club,
      ligue: null,
    }));
}

export function createFffExport(
  state: CompetitionState,
  encoding: "win" | "utf8",
): Buffer {
  const lines = [
    `FFF;${encoding === "win" ? "WIN" : "UTF8"};CLASSEMENT;FFE`,
    `${frenchDate(state.info.date)};;;;`,
  ];
  const statusCodes = state.info.exportMeta?.fffStatusCodes ?? {
    ranked: "t",
    unranked: "p",
  };
  const omitEliminated = state.info.exportMeta?.fffOmitEliminated ?? true;
  for (const row of exportRows(state)) {
    if (row.status === "eliminated" && omitEliminated) continue;
    for (const person of membersForFfe(state, row)) {
      const qualified = row.status === "active" && row.rank !== null;
      const rank = row.rank?.toString() ?? "";
      lines.push(
        `${person.lastName},${person.firstName},${person.birthDate ? frenchDate(person.birthDate) : ""},${person.sex ?? ""},${person.nation ?? "FRA"};,,;${person.license ?? ""},${person.ligue ?? ""},${person.club ?? ""},${rank},${decimalScore(state, row.score)};${rank},${qualified ? statusCodes.ranked : statusCodes.unranked};`,
      );
    }
  }
  const content = `${lines.join("\r\n")}\r\n`;
  return encoding === "win"
    ? iconv.encode(content, "windows-1252")
    : Buffer.from(content, "utf8");
}

function xml(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function xmlStatus(
  state: CompetitionState,
  status: EntityStatus,
  ranked: boolean,
): string {
  const codes = state.info.exportMeta?.xmlStatusCodes ?? {
    ranked: "Q",
    unranked: "A",
    withdrawn: "A",
    forfeit: "F",
    eliminated: "E",
  };
  if (status === "eliminated") return codes.eliminated;
  if (status === "forfeit") return codes.forfeit;
  if (status === "withdrawn") return codes.withdrawn;
  return ranked ? codes.ranked : codes.unranked;
}

export function createXmlFfeExport(state: CompetitionState): Buffer {
  const generated = now();
  const date = frenchDate(state.info.date, ".");
  const startYear =
    Number(state.info.date.slice(0, 4)) -
    (Number(state.info.date.slice(5, 7)) < 9 ? 1 : 0);
  const meta = state.info.exportMeta;
  const weaponCode = xml(meta?.xmlWeaponCode ?? "SL");
  let id = 0;
  const tireurs = exportRows(state).flatMap((row) =>
    membersForFfe(state, row).map((person) => {
      id += 1;
      return `    <Tireur ID="${id}" Nom="${xml(person.lastName)}" Prenom="${xml(person.firstName)}" DateNaissance="${person.birthDate ? frenchDate(person.birthDate, ".") : ""}" Sexe="${xml(person.sex ?? "X")}" Nation="${xml(person.nation ?? "FRA")}" Licence="${xml(person.license)}" Club="${xml(person.club)}" Ligue="${xml(person.ligue)}" Classement="${xml(row.rank)}" Points="${decimalScore(state, row.score)}" Statut="${xmlStatus(state, row.status, row.rank !== null)}"/>`;
    }),
  );
  const content = `<?xml version="1.0" encoding="ISO-8859-1"?>\r\n<!DOCTYPE BaseCompetitionIndividuelle>\r\n<BaseCompetitionIndividuelle xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" Championnat="FFE" ID="${xml(meta?.idExtranetFfe)}" Arme="${weaponCode}" Sexe="${meta?.sexe === "H" ? "M" : meta?.sexe === "F" ? "F" : "X"}" Domaine="I" Federation="FFE" Categorie="${xml(state.info.category)}" TitreLong="${xml(meta?.titreLong ?? state.info.name)}" Annee="${startYear}/${startYear + 1}" Date="${date}" DateDebut="${date}" DateFin="${date}" DateFichierXML="${pad(generated.getDate())}.${pad(generated.getMonth() + 1)}.${generated.getFullYear()} ${pad(generated.getHours())}:${pad(generated.getMinutes())}" Type="I">\r\n  <Tireurs>\r\n${tireurs.join("\r\n")}\r\n  </Tireurs>\r\n  <Arbitres/>\r\n  <Equipes/>\r\n</BaseCompetitionIndividuelle>\r\n`;
  return iconv.encode(content, "latin1");
}

export async function createXlsxExport(
  state: CompetitionState,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Kata-Choregraphie-SL";
  workbook.created = now();
  workbook.modified = now();
  workbook.lastPrinted = now();
  const ranking = workbook.addWorksheet("Classement", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  ranking.columns = [
    { header: "Rang", key: "rank", width: 10 },
    { header: "Nom", key: "name", width: 32 },
    { header: "Club", key: "club", width: 24 },
    { header: "Note finale", key: "score", width: 16 },
    { header: "Statut", key: "status", width: 16 },
  ];
  for (const row of exportRows(state)) {
    const excelRow = ranking.addRow({
      rank: row.rank,
      name: row.name,
      club: row.club,
      score: row.score ?? STATUS_LABELS[row.status],
      status: row.rank !== null ? "Classé" : STATUS_LABELS[row.status],
    });
    if (row.score !== null) excelRow.getCell("score").numFmt = "0.00";
  }
  ranking.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ranking.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF14555E" },
  };
  ranking.autoFilter = "A1:E1";

  const details = workbook.addWorksheet("Détail par juge", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  details.columns = [
    { header: "Nom", key: "name", width: 32 },
    { header: "Juge", key: "judge", width: 10 },
    {
      header: state.info.mode === "kata" ? "Technique" : "N1",
      key: "first",
      width: 16,
    },
    {
      header: state.info.mode === "kata" ? "Engagement" : "N2",
      key: "second",
      width: 16,
    },
    { header: "Total juge", key: "total", width: 16 },
  ];
  for (const row of exportRows(state)) {
    for (const judge of row.result?.judgeResults ?? []) {
      const detailRow = details.addRow({
        name: row.name,
        judge: judge.judgeSlot,
        first:
          judge.components[state.info.mode === "kata" ? "technical" : "n1"],
        second:
          judge.components[state.info.mode === "kata" ? "engagement" : "n2"],
        total: judge.combined,
      });
      for (const key of ["first", "second", "total"])
        detailRow.getCell(key).numFmt = "0.00";
    }
  }
  details.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  details.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF14555E" },
  };
  return normalizeZipDates(
    Buffer.from(await workbook.xlsx.writeBuffer()),
    now(),
  );
}

function normalizeZipDates(buffer: Buffer, date: Date): Buffer {
  const normalized = Buffer.from(buffer);
  const dosTime =
    (date.getHours() << 11) |
    (date.getMinutes() << 5) |
    Math.floor(date.getSeconds() / 2);
  const dosDate =
    ((date.getFullYear() - 1980) << 9) |
    ((date.getMonth() + 1) << 5) |
    date.getDate();
  for (let offset = 0; offset <= normalized.length - 16; offset += 1) {
    const signature = normalized.readUInt32LE(offset);
    if (signature === 0x04034b50) {
      normalized.writeUInt16LE(dosTime, offset + 10);
      normalized.writeUInt16LE(dosDate, offset + 12);
    } else if (signature === 0x02014b50) {
      normalized.writeUInt16LE(dosTime, offset + 12);
      normalized.writeUInt16LE(dosDate, offset + 14);
    }
  }
  return normalized;
}

function pdfBytes(document: jsPDF): Buffer {
  document.setProperties({
    title: "Kata-Choregraphie-SL",
    creator: "Kata-Choregraphie-SL",
  });
  document.setCreationDate(now());
  document.setFileId("4B43534C5048415345364558504F5254");
  return Buffer.from(document.output("arraybuffer"));
}

function pdfHeader(
  document: jsPDF,
  state: CompetitionState,
  title: string,
): void {
  document.setTextColor(20, 85, 94);
  document.setFontSize(10);
  document.text("Kata · Chorégraphie", 14, 14);
  document.setTextColor(33, 38, 43);
  document.setFontSize(22);
  document.text(title, 14, 27);
  document.setFontSize(10);
  document.setTextColor(86, 94, 102);
  document.text(`${state.info.name} · ${frenchDate(state.info.date)}`, 14, 34);
}

export function createRankingPdf(state: CompetitionState): Buffer {
  const document = new jsPDF({ format: "a4", unit: "mm" });
  pdfHeader(document, state, "Classement");
  autoTable(document, {
    startY: 42,
    head: [["Rang", "Nom", "Club", "Note finale", "Statut"]],
    body: exportRows(state).map((row) => [
      row.rank?.toString() ?? "—",
      row.name,
      row.club ?? "",
      scoreText(state, row.score) || "—",
      row.rank !== null ? "Classé" : STATUS_LABELS[row.status],
    ]),
    styles: { font: "helvetica", fontSize: 10 },
    headStyles: { fillColor: [20, 85, 94] },
  });
  return pdfBytes(document);
}

export function createScoreSheetsPdf(state: CompetitionState): Buffer {
  const document = new jsPDF({ format: "a4", unit: "mm" });
  const profile = state.rulesProfile;
  const sheets = Math.max(1, state.info.judgesCount);
  for (let judge = 1; judge <= sheets; judge += 1) {
    if (judge > 1) document.addPage();
    pdfHeader(document, state, `Feuille de notation vierge · Juge ${judge}`);
    let y = 44;
    document.setFontSize(11);
    document.text(
      "Participant / équipe : ____________________________________",
      14,
      y,
    );
    y += 11;
    if (profile?.units.kind === "fixedCells") {
      const technical = profile.components.find(
        ({ kind }) => kind === "subtractive",
      );
      const engagement = profile.components.find(
        ({ id }) => id === "engagement",
      );
      for (const cell of profile.units.cells) {
        document.setFont("helvetica", "bold");
        document.text(cell.label, 14, y);
        document.setFont("helvetica", "normal");
        y += 5;
        if (technical?.kind === "subtractive") {
          document.setFontSize(8);
          document.text(
            technical.deductions
              .map(
                ({ label, value }) =>
                  `${label} (${value.toLocaleString("fr-FR")})`,
              )
              .join(" · "),
            16,
            y,
            { maxWidth: 180 },
          );
          y += 12;
        }
        if (engagement?.kind === "additiveGrid") {
          document.setFontSize(8);
          document.text(
            `Engagement : ${engagement.criteria.map(({ label }) => label).join(" · ")}`,
            16,
            y,
            { maxWidth: 180 },
          );
          y += 10;
        }
        document.line(14, y, 196, y);
        y += 7;
      }
    } else if (profile?.units.kind === "declaredPhrases") {
      const n1 = profile.components.find(({ kind }) => kind === "perUnitGrid");
      const n2 = profile.components.find(({ id }) => id === "n2");
      document.text("N1 · phrases d’armes", 14, y);
      y += 7;
      if (n1?.kind === "perUnitGrid")
        document.text(
          n1.criteria.map(({ label }) => label).join(" · "),
          16,
          y,
          { maxWidth: 180 },
        );
      y += 22;
      document.text("N2 · artistique", 14, y);
      y += 7;
      if (n2?.kind === "additiveGrid")
        document.text(
          n2.criteria.map(({ label }) => label).join(" · "),
          16,
          y,
          { maxWidth: 180 },
        );
    }
  }
  return pdfBytes(document);
}

export function createCompetitorPdf(
  state: CompetitionState,
  entityId: string,
): Buffer | null {
  const row = exportRows(state).find(
    (candidate) => candidate.entityId === entityId,
  );
  if (!row) return null;
  const document = new jsPDF({ format: "a4", unit: "mm" });
  pdfHeader(document, state, `Fiche compétiteur · ${row.name}`);
  document.setFontSize(12);
  document.text(`Club : ${row.club ?? "—"}`, 14, 45);
  document.text(
    `Statut : ${row.rank !== null ? `Classé ${row.rank}` : STATUS_LABELS[row.status]}`,
    14,
    53,
  );
  document.text(`Note finale : ${scoreText(state, row.score) || "—"}`, 14, 61);
  autoTable(document, {
    startY: 72,
    head: [
      [
        "Juge",
        state.info.mode === "kata" ? "Technique" : "N1",
        state.info.mode === "kata" ? "Engagement" : "N2",
        "Total",
      ],
    ],
    body: (row.result?.judgeResults ?? []).map((judge) => [
      `Juge ${judge.judgeSlot}`,
      scoreText(
        state,
        judge.components[state.info.mode === "kata" ? "technical" : "n1"] ??
          null,
      ),
      scoreText(
        state,
        judge.components[state.info.mode === "kata" ? "engagement" : "n2"] ??
          null,
      ),
      scoreText(state, judge.combined),
    ]),
    headStyles: { fillColor: [20, 85, 94] },
  });
  return pdfBytes(document);
}

function penaltyJson(state: CompetitionState, row: ExportRow) {
  const applied = new Set(row.result?.appliedPenaltyEventIds ?? []);
  return state.penalties
    .filter((entry) => entry.entityId === row.entityId && applied.has(entry.id))
    .map((entry) => {
      const definition =
        state.rulesProfile?.cards.find(({ id }) => id === entry.reasonCode) ??
        state.rulesProfile?.fixedPenalties.find(
          ({ id }) => id === entry.penaltyId,
        );
      const vote = state.votes.find(
        ({ subject }) =>
          subject.kind === "penalty" && subject.proposalId === entry.id,
      );
      const ballots = Object.values(vote?.ballots ?? {});
      return {
        type: entry.kind === "card" ? "carton" : "penalite_fixe",
        couleur:
          entry.card === "red"
            ? "rouge"
            : entry.card === "yellow"
              ? "jaune"
              : entry.card === "black"
                ? "noir"
                : entry.card === "green"
                  ? "vert"
                  : null,
        motif:
          entry.customLabel ??
          definition?.label ??
          entry.reasonCode ??
          entry.penaltyId ??
          "Pénalité",
        points:
          entry.customValue ??
          ("effect" in (definition ?? {}) &&
          definition &&
          "effect" in definition &&
          definition.effect.kind === "points"
            ? definition.effect.value * entry.count
            : (row.result?.penaltyPoints ?? 0)),
        vote: vote
          ? {
              pour: ballots.filter((choice) => choice === "for").length,
              contre: ballots.filter((choice) => choice !== "for").length,
            }
          : null,
      };
    });
}

function statusJson(
  status: EntityStatus,
): "classe" | "forfait" | "abandon" | "elimine" {
  return status === "active"
    ? "classe"
    : status === "withdrawn"
      ? "abandon"
      : status === "eliminated"
        ? "elimine"
        : "forfait";
}

export function createNationalJson(
  state: CompetitionState,
): Record<string, unknown> {
  const profile = state.rulesProfile;
  const meta = state.info.exportMeta;
  const divisor = profile?.combination.finalScale?.divideBy ?? 1;
  const results = exportRows(state).map((row) => {
    const result = row.result;
    const team = state.teams.find(({ id }) => id === row.entityId);
    const person =
      state.competitors.find(({ id }) => id === row.entityId) ??
      team?.members.find(({ isCaptain }) => isCaptain);
    const base = {
      rang: row.rank,
      statut: statusJson(row.status),
      entite: state.info.mode === "kata" ? "individu" : "equipe",
      licence_ffe: person?.license ?? "",
      engage_via_extranet: person?.license !== null,
      nom: person?.lastName ?? team?.name ?? row.name,
      prenom: person?.firstName ?? "",
      date_naissance:
        "birthDate" in (person ?? {})
          ? (person as { birthDate: string | null }).birthDate
          : null,
      sexe:
        "sex" in (person ?? {}) ? (person as { sex: string | null }).sex : null,
      nationalite:
        "nation" in (person ?? {})
          ? (person as { nation: string | null }).nation
          : "FRA",
      club: { nom: row.club ?? "", code: "" },
      ligue:
        "ligue" in (person ?? {})
          ? (person as { ligue: string | null }).ligue
          : null,
      categorie_age: "senior",
      surclassement: false,
      note_finale: result?.finalScore ?? null,
      note_finale_affichee:
        result?.finalScore == null ? null : scoreText(state, result.finalScore),
      penalites: penaltyJson(state, row),
      bonifications:
        result?.appliedBonusIds.map((id) => ({
          type: id,
          points: profile?.bonuses.find((bonus) => bonus.id === id)?.value ?? 0,
        })) ?? [],
      departage: row.ranking?.tieBreak ?? null,
    };
    if (state.info.mode === "kata") {
      return {
        ...base,
        notes: result
          ? {
              technique_sur_75: result.componentScores["technical"] ?? null,
              engagement_sur_25: result.componentScores["engagement"] ?? null,
              note_sur_100_apres_malus: result.combinedAfterFixedPenalties,
              detail_juges: result.judgeResults.map((judge) => ({
                slot: judge.judgeSlot,
                technique: judge.components["technical"] ?? null,
                engagement: judge.components["engagement"] ?? null,
              })),
            }
          : null,
      };
    }
    return {
      ...base,
      equipe: team
        ? {
            nom: team.name,
            capitaine_licence:
              team.members.find(({ isCaptain }) => isCaptain)?.license ?? "",
            membres: team.members.map((member) => ({
              licence_ffe: member.license ?? "",
              nom: member.lastName,
              prenom: member.firstName,
              role:
                member.role === "competitor"
                  ? "combattant"
                  : member.role === "extra"
                    ? "figurant"
                    : "assistant",
            })),
          }
        : null,
      notes: result
        ? {
            nfj: result.judgeResults.map(({ combined }) => combined),
            nfj_eliminees:
              result.excludedJudgeScores.length > 0
                ? result.excludedJudgeScores
                : null,
            moyenne_nfj: result.aggregatedJudgeScore,
            penalites_totales:
              result.fixedPenaltyPoints / divisor + result.penaltyPoints,
            bonification: result.bonusPoints,
            nfp: result.finalScore,
            n1_moyenne: result.componentScores["n1"] ?? null,
            n2_moyenne: result.componentScores["n2"] ?? null,
          }
        : null,
    };
  });
  return nationalRankingExportSchema.parse({
    schema_version: "1.0",
    generateur: {
      logiciel: "Kata-Choregraphie-SL",
      version: "0.1.0",
      profil_reglement: {
        nom: profile?.name ?? "",
        revision: profile?.revision ?? 0,
      },
    },
    competition: {
      id_extranet_ffe: meta?.idExtranetFfe ?? "",
      discipline: "sabre-laser",
      epreuve:
        state.info.mode === "kata"
          ? "epreuve-technique"
          : "combat-choregraphie",
      mode: state.info.mode,
      categorie_epreuve: state.info.category,
      niveau: state.info.level,
      qualificative: meta?.qualificative ?? false,
      saison: profile?.season ?? "",
      date: state.info.date,
      categorie_age: "senior",
      sexe: meta?.sexe ?? "mixte",
      ligue_organisatrice: { code: "", nom: meta?.ligueOrganisatrice ?? "" },
      lieu: meta?.lieu ?? "",
      nb_juges: state.info.judgesCount,
      livret_source: profile?.sourceRegulation ?? "",
    },
    effectif_total:
      state.info.mode === "kata"
        ? state.competitors.length
        : state.teams.length,
    resultats: results,
    signature: {
      dt_referent_asl: meta?.dtReferentAsl ?? "",
      date_validation: now().toISOString(),
    },
  });
}
