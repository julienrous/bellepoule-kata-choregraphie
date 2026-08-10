import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { resolve } from "node:path";

test.setTimeout(90_000);

const shortCriterion: Record<string, string> = {
  bladePath: "Trajectoires",
  coordination: "Coordination",
  form: "Forme",
  placement: "Espace",
  posture: "Posture",
};

type CellDeductions = string[][];

async function createCanonicalCompetition(table: Page): Promise<string> {
  await table.goto("/table");
  await table.getByRole("button", { name: "Nouvelle compétition" }).click();
  await table
    .getByLabel("Nom de la compétition")
    .fill("Open Kata Canonique G4");
  await table.getByLabel("Niveau").selectOption("national");
  await table.getByLabel("Date").fill("2026-03-14");
  await table.getByLabel("Nombre de juges").fill("3");
  await table.getByRole("button", { name: "Créer la compétition" }).click();

  await table.getByRole("button", { name: "Règlements" }).click();
  await table
    .getByRole("button", { name: /Kata 2025-2026\s+Officiel/ })
    .click();
  await table
    .getByRole("button", { name: "Dupliquer pour la saison suivante" })
    .click();
  await table.getByLabel("Nom du profil").fill("Kata 2025-2026 (test)");
  await table
    .getByText("Cellule 2 — Forme 2")
    .locator("..")
    .getByRole("spinbutton")
    .fill("4");
  await table.getByRole("button", { name: "Enregistrer le profil" }).click();
  await table
    .getByRole("button", { name: "Assigner à la compétition" })
    .click();

  await table.getByRole("button", { name: /Participants/ }).click();
  await table
    .locator('input[type="file"][accept=".fff"]')
    .setInputFiles(resolve("tests/fixtures/participants-kata-utf8.fff"));
  const martin = table
    .locator(".participant-card")
    .filter({ hasText: "MARTIN" });
  await martin.locator("summary").click();
  for (let index = 1; index <= 5; index += 1) {
    const checkbox = martin.getByRole("checkbox", {
      name: `Connexion après F${index}`,
    });
    await checkbox.click();
    await expect(checkbox).toBeChecked();
  }
  const bernard = table
    .locator(".participant-card")
    .filter({ hasText: "BERNARD" });
  await bernard.locator("summary").click();
  table.once("dialog", (dialog) => void dialog.accept("Forfait médical"));
  await bernard.getByRole("button", { name: "Marquer forfait" }).click();

  await table.getByRole("button", { name: "Ordres de passage" }).click();
  await table.getByRole("button", { name: "Tirage au sort" }).click();
  await expect(table.getByRole("button", { name: "2 Conduite" })).toBeEnabled();
  for (const column of await table.locator(".order-column").all()) {
    const first = column.locator("li").first();
    if (await first.getByText(/DURAND/).count()) {
      await column
        .locator("li")
        .filter({ hasText: "MARTIN" })
        .getByRole("button", { name: "Monter" })
        .click();
    }
  }
  await table.getByRole("button", { name: "Conduite", exact: true }).click();
  const qr = await table.request.get("/api/qr?format=json");
  return ((await qr.json()) as { accessCode: string }).accessCode;
}

async function pairJudge(
  browser: Browser,
  accessCode: string,
  number: number,
  name: string,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:8420",
    hasTouch: true,
    viewport: { width: 768, height: 1024 },
  });
  const page = await context.newPage();
  await page.goto(`/j?code=${accessCode}`);
  await page.getByLabel("Votre prénom (facultatif)").fill(name);
  await page
    .getByRole("button", { name: new RegExp(`Juge ${number}.*Disponible`) })
    .click();
  await expect(page.getByText(`Juge ${number} — ${name}`)).toBeVisible();
  return { context, page };
}

async function pairPresident(
  browser: Browser,
  accessCode: string,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:8420",
    hasTouch: true,
    viewport: { width: 768, height: 1024 },
  });
  const page = await context.newPage();
  await page.goto(`/president?code=${accessCode}`);
  await page.getByLabel("Votre prénom (facultatif)").fill("Solène");
  await page.getByRole("button", { name: /Président.*Disponible/ }).click();
  return { context, page };
}

async function enterRunOne(
  page: Page,
  deductions: CellDeductions,
  passCounts: number[],
  missedCellIndex: number | null = null,
  screenshotPath?: string,
): Promise<void> {
  await page.getByRole("button", { name: "Lancer la saisie" }).click();
  if (screenshotPath)
    await page.screenshot({ path: screenshotPath, fullPage: true });
  for (let cellIndex = 0; cellIndex < deductions.length; cellIndex += 1) {
    for (const criterion of deductions[cellIndex] ?? []) {
      const button = page
        .locator(".deduction-button")
        .filter({ hasText: shortCriterion[criterion] })
        .first();
      await button.click();
      await expect(button).toHaveText(/×1/);
    }
    let currentPass = 0;
    if (missedCellIndex === cellIndex) {
      await page.getByRole("button", { name: "Passe suivante" }).click();
      await page.getByRole("button", { name: "Passe suivante" }).click();
      currentPass = 2;
      await page.getByRole("button", { name: "Passe oubliée = 0" }).click();
      await page
        .getByRole("button", { name: /Confirmer : passe oubliée/ })
        .click();
    }
    if (cellIndex < deductions.length - 1) {
      for (let pass = currentPass; pass < passCounts[cellIndex]!; pass += 1)
        await page.getByRole("button", { name: "Passe suivante" }).click();
    }
  }
  await page
    .getByRole("button", { name: "Récapitulatif", exact: true })
    .click();
}

async function validateRun(page: Page, expectedTotal: string): Promise<void> {
  await expect(
    page.getByText(new RegExp(`Total technique\\s+${expectedTotal}`)),
  ).toBeVisible();
  const validate = page.getByRole("button", { name: "Valider mes notes" });
  await expect(validate).toBeEnabled();
  await validate.click();
  await expect(page.getByText(/Notes validées/)).toBeVisible();
}

async function returnToList(page: Page): Promise<void> {
  await page.getByRole("button", { name: /Menu/ }).click();
  await page.getByRole("button", { name: "Liste des passages" }).click();
}

async function enterRunTwo(
  page: Page,
  values: number[][],
  connections: number[],
  screenshotPath?: string,
): Promise<void> {
  await page.getByRole("button", { name: "2e passage" }).click();
  await page.getByRole("button", { name: "Lancer la saisie" }).click();
  if (screenshotPath)
    await page.screenshot({ path: screenshotPath, fullPage: true });
  for (let cellIndex = 0; cellIndex < values.length; cellIndex += 1) {
    const scales = page.locator(".score-scale");
    for (let criterion = 0; criterion < 3; criterion += 1) {
      const button = scales.nth(criterion).getByRole("button", {
        name: String(values[cellIndex]![criterion]),
        exact: true,
      });
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
    }
    if (cellIndex < connections.length) {
      const button = scales.nth(3).getByRole("button", {
        name: String(connections[cellIndex]),
        exact: true,
      });
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
    }
    if (cellIndex < values.length - 1)
      await page.getByRole("button", { name: "Cellule suivante" }).click();
  }
  await page.getByRole("button", { name: "Récapitulatif" }).click();
}

test("G4-E2E-01 déroule le kata canonique avec trois juges et le classement exact", async ({
  browser,
  page: table,
}) => {
  const accessCode = await createCanonicalCompetition(table);
  const judges = await Promise.all([
    pairJudge(browser, accessCode, 1, "Camille"),
    pairJudge(browser, accessCode, 2, "Maxime"),
    pairJudge(browser, accessCode, 3, "Claire"),
  ]);
  const president = await pairPresident(browser, accessCode);
  await expect(
    table.getByLabel("Présence du jury").locator(".online"),
  ).toHaveCount(4);
  await judges[0]!.page.screenshot({
    path: "docs/gates/g4/judge-passages.png",
    fullPage: true,
  });

  const martinRun1: CellDeductions[] = [
    [
      ["form", "placement"],
      ["bladePath"],
      [],
      ["posture", "coordination"],
      ["form", "bladePath"],
      ["placement"],
    ],
    [
      ["bladePath"],
      ["posture"],
      ["placement"],
      [],
      ["form", "posture"],
      ["form"],
    ],
    [
      ["form", "posture", "placement"],
      ["bladePath"],
      ["placement"],
      ["coordination"],
      ["form", "bladePath", "posture"],
      ["posture", "placement"],
    ],
  ];
  await table.getByRole("button", { name: "Lancer le passage" }).click();
  await Promise.all(
    judges.map(({ page }, index) =>
      enterRunOne(
        page,
        martinRun1[index]!,
        [6, 4, 6, 6, 6, 6],
        null,
        index === 0 ? "docs/gates/g4/judge-run1.png" : undefined,
      ),
    ),
  );
  table.once("dialog", (dialog) => void dialog.accept());
  await table.getByRole("button", { name: "Terminer le passage" }).click();
  await Promise.all(
    judges.map(({ page }, index) =>
      validateRun(page, ["68,5", "69,75", "67,25"][index]!),
    ),
  );

  await table.getByLabel("Sanction").selectOption("areaExit");
  await table.getByRole("button", { name: "Proposer" }).click();
  await president.page.screenshot({
    path: "docs/gates/g4/president-queue.png",
    fullPage: true,
  });
  await president.page
    .getByRole("button", { name: "Valider", exact: true })
    .click();
  await table.getByLabel("Carton").check();
  await table.getByLabel("Sanction").selectOption("lateCall");
  await table.getByRole("button", { name: "Proposer" }).click();
  await president.page
    .getByRole("button", { name: "Valider", exact: true })
    .click();

  await table.locator(".passage-row").filter({ hasText: "DURAND" }).click();
  await table.getByRole("button", { name: "Lancer le passage" }).click();
  await Promise.all(judges.map(({ page }) => returnToList(page)));
  const durandRun1: CellDeductions[] = [
    [
      [],
      ["posture", "placement"],
      ["bladePath"],
      [],
      ["posture"],
      ["placement"],
    ],
    [["placement"], ["posture"], ["form"], [], ["posture"], []],
    [
      [],
      ["bladePath"],
      ["bladePath"],
      ["placement"],
      ["posture", "placement"],
      [],
    ],
  ];
  await Promise.all(
    judges.map(({ page }, index) =>
      enterRunOne(page, durandRun1[index]!, [6, 4, 6, 6, 6, 6], 1),
    ),
  );
  table.once("dialog", (dialog) => void dialog.accept());
  await table.getByRole("button", { name: "Terminer le passage" }).click();
  await Promise.all(
    judges.map(({ page }, index) =>
      validateRun(page, ["69,375", "69,125", "68,875"][index]!),
    ),
  );

  await table.getByLabel("Sanction").selectOption("missedGesture");
  await table.getByRole("button", { name: "Proposer" }).click();
  await president.page
    .getByRole("button", { name: "Valider", exact: true })
    .click();

  await table
    .locator(".run-tabs")
    .getByRole("button", { name: "2e passage" })
    .click();
  await table.locator(".passage-row").filter({ hasText: "MARTIN" }).click();
  await table.getByRole("button", { name: "Lancer le passage" }).click();
  await Promise.all(judges.map(({ page }) => returnToList(page)));
  const martinRun2 = [
    [
      [8, 7, 4],
      [7, 7, 4],
      [9, 8, 5],
      [8, 8, 4],
      [7, 6, 3],
      [8, 7, 4],
    ],
    [
      [8, 8, 4],
      [8, 7, 4],
      [7, 9, 5],
      [8, 9, 4],
      [7, 7, 3],
      [8, 8, 4],
    ],
    [
      [7, 7, 4],
      [7, 6, 4],
      [8, 8, 5],
      [7, 8, 4],
      [6, 6, 3],
      [7, 7, 4],
    ],
  ];
  const martinConnections = [
    [2, 1, 2, 2, 1],
    [2, 2, 2, 2, 2],
    [1, 1, 2, 1, 1],
  ];
  await Promise.all(
    judges.map(({ page }, index) =>
      enterRunTwo(
        page,
        martinRun2[index]!,
        martinConnections[index]!,
        index === 0 ? "docs/gates/g4/judge-run2.png" : undefined,
      ),
    ),
  );
  table.once("dialog", (dialog) => void dialog.accept());
  await table.getByRole("button", { name: "Terminer le passage" }).click();
  await Promise.all(
    judges.map(async ({ page }) => {
      const validate = page.getByRole("button", { name: "Valider mes notes" });
      await expect(validate).toBeEnabled();
      await validate.click();
      await expect(page.getByText(/Notes validées/)).toBeVisible();
    }),
  );

  await table.locator(".passage-row").filter({ hasText: "DURAND" }).click();
  await table.getByRole("button", { name: "Lancer le passage" }).click();
  await Promise.all(judges.map(({ page }) => returnToList(page)));
  const durandRun2 = [
    [
      [7, 7, 3],
      [6, 5, 3],
      [7, 7, 3],
      [8, 7, 3],
      [7, 6, 3],
      [7, 7, 3],
    ],
    [
      [7, 7, 3],
      [6, 6, 3],
      [8, 7, 3],
      [8, 7, 3],
      [7, 7, 3],
      [7, 7, 3],
    ],
    [
      [7, 6, 3],
      [6, 5, 3],
      [7, 7, 3],
      [7, 7, 3],
      [7, 6, 3],
      [7, 6, 3],
    ],
  ];
  await Promise.all(
    judges.map(({ page }, index) => enterRunTwo(page, durandRun2[index]!, [])),
  );
  table.once("dialog", (dialog) => void dialog.accept());
  await table.getByRole("button", { name: "Terminer le passage" }).click();
  await Promise.all(
    judges.map(async ({ page }) => {
      const validate = page.getByRole("button", { name: "Valider mes notes" });
      await expect(validate).toBeEnabled();
      await validate.click();
      await expect(page.getByText(/Notes validées/)).toBeVisible();
    }),
  );

  await table.getByRole("button", { name: "Résultats", exact: true }).click();
  await expect(
    table.locator("tbody tr").filter({ hasText: "MARTIN Léa" }),
  ).toContainText("15,99");
  await table
    .getByLabel("Feuille")
    .selectOption({ label: "MARTIN Léa · judge-2 · run2" });
  await table.getByLabel("Cellule").selectOption("cell3");
  await table.getByLabel("Critère à corriger").selectOption("fluidity");
  await table.getByLabel("Nouvelle valeur").fill("9");
  await table
    .getByLabel("Motif obligatoire")
    .fill("Erreur de saisie constatée avec le juge 2 — 9 annoncé oralement.");
  await table.getByRole("button", { name: "Appliquer la correction" }).click();
  await expect(table.getByText("1 correction tracée")).toBeVisible();
  await table.getByRole("button", { name: "Classement" }).click();
  await expect(
    table.locator("tbody tr").filter({ hasText: "DURAND Hugo" }),
  ).toContainText("16,13");
  await expect(
    table.locator("tbody tr").filter({ hasText: "MARTIN Léa" }),
  ).toContainText("16,01");

  await Promise.all(judges.map(({ context }) => context.close()));
  await president.context.close();
});
