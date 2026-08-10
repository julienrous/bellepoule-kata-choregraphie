import type { CompetitorInput, Team } from "@kcsl/shared";

export interface ImportReport<T> {
  entries: T[];
  errors: Array<{ line: number; reason: string }>;
  warnings: string[];
}

function isoDate(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, day, month, year] = match;
  const date = `${year}-${month}-${day}`;
  return Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ? null : date;
}

function parseFffText(text: string): ImportReport<CompetitorInput> {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const entries: CompetitorInput[] = [];
  const errors: ImportReport<CompetitorInput>["errors"] = [];
  for (let index = 1; index < lines.length; index += 1) {
    const line = lines[index]?.trim();
    if (!line || /^\d{2}\/\d{2}\/\d{4};/.test(line)) continue;
    const sections = line.split(";");
    const identity = sections[0]?.split(",") ?? [];
    const federation = sections[2]?.split(",") ?? [];
    if (identity.length < 5 || federation.length < 3) {
      errors.push({
        line: index + 1,
        reason: "sections obligatoires manquantes",
      });
      continue;
    }
    const [lastName = "", firstName = "", birth = "", sex = "", nation = ""] =
      identity;
    const birthDate = isoDate(birth);
    if (!lastName.trim() || !firstName.trim() || !birthDate) {
      errors.push({
        line: index + 1,
        reason: birthDate
          ? "nom ou prénom manquant"
          : "date de naissance invalide",
      });
      continue;
    }
    entries.push({
      lastName: lastName.trim().toUpperCase(),
      firstName: firstName.trim(),
      birthDate,
      sex: sex === "M" || sex === "F" ? sex : null,
      nation: nation.trim() || "FRA",
      license: federation[0]?.trim() || null,
      ligue: federation[1]?.trim() || null,
      club: federation[2]?.trim() || null,
    });
  }
  return {
    entries,
    errors,
    warnings: duplicateWarnings(entries.map(({ license }) => license)),
  };
}

function duplicateWarnings(licenses: Array<string | null>): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const license of licenses) {
    if (!license) continue;
    if (seen.has(license)) duplicates.add(license);
    seen.add(license);
  }
  return [...duplicates].map(
    (license) => `La licence ${license} apparaît plusieurs fois.`,
  );
}

export async function parseFff(
  file: File,
): Promise<ImportReport<CompetitorInput>> {
  const bytes = await file.arrayBuffer();
  const probe = new TextDecoder("utf-8")
    .decode(bytes.slice(0, 80))
    .replace(/^\uFEFF/, "");
  const encoding = probe.split(/[;\r\n]/)[1]?.toUpperCase();
  const decoder = new TextDecoder(
    encoding === "WIN" ? "windows-1252" : "utf-8",
  );
  return parseFffText(decoder.decode(bytes));
}

function headerIndex(headers: string[], ...candidates: string[]): number {
  return headers.findIndex((header) =>
    candidates.includes(header.toLowerCase()),
  );
}

export async function parseChoreoCsv(file: File): Promise<ImportReport<Team>> {
  const bytes = await file.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter(Boolean);
  const separator =
    (lines[0]?.match(/;/g)?.length ?? 0) >= (lines[0]?.match(/,/g)?.length ?? 0)
      ? ";"
      : ",";
  const headers = (lines.shift() ?? "")
    .split(separator)
    .map((value) => value.trim());
  const teamAt = headerIndex(headers, "equipe", "équipe", "team");
  const clubAt = headerIndex(headers, "club");
  const lastAt = headerIndex(headers, "nom", "lastname");
  const firstAt = headerIndex(headers, "prenom", "prénom", "firstname");
  const licenseAt = headerIndex(headers, "licence", "license");
  const roleAt = headerIndex(headers, "role", "rôle");
  const captainAt = headerIndex(headers, "capitaine", "captain");
  const errors: ImportReport<Team>["errors"] = [];
  const grouped = new Map<string, Team>();
  const licenses: Array<string | null> = [];
  lines.forEach((line, index) => {
    const values = line.split(separator).map((value) => value.trim());
    const teamName = values[teamAt] ?? "";
    if (!teamName || !values[lastAt] || !values[firstAt]) {
      errors.push({
        line: index + 2,
        reason: "équipe, nom ou prénom manquant",
      });
      return;
    }
    const roleValue = (values[roleAt] ?? "competitor").toLowerCase();
    const role = roleValue.includes("figur")
      ? "extra"
      : roleValue.includes("assistant")
        ? "stageAssistant"
        : "competitor";
    const license = values[licenseAt] || null;
    licenses.push(license);
    const team = grouped.get(teamName) ?? {
      id: crypto.randomUUID(),
      name: teamName,
      club: values[clubAt] || null,
      members: [],
      status: "active",
    };
    team.members.push({
      id: crypto.randomUUID(),
      lastName: values[lastAt]!.toUpperCase(),
      firstName: values[firstAt]!,
      license,
      role,
      isCaptain: /^(1|o|oui|yes|x|true)$/i.test(values[captainAt] ?? ""),
    });
    grouped.set(teamName, team);
  });
  const entries = [...grouped.values()].filter((team) => {
    if (team.members.filter(({ isCaptain }) => isCaptain).length === 1)
      return true;
    errors.push({
      line: 0,
      reason: `L’équipe ${team.name} doit avoir un capitaine unique.`,
    });
    return false;
  });
  return { entries, errors, warnings: duplicateWarnings(licenses) };
}
