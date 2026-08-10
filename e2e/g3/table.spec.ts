import { expect, test, type Page } from "@playwright/test";
import { resolve } from "node:path";

test.use({ viewport: { width: 1280, height: 800 } });

async function createCompetition(
  page: Page,
  name: string,
  mode: "kata" | "choreo" = "kata",
): Promise<void> {
  await page.getByRole("button", { name: "Nouvelle compétition" }).click();
  await page.getByLabel("Nom de la compétition").fill(name);
  if (mode === "choreo") await page.getByLabel("Chorégraphie").check();
  await page.getByLabel("Niveau").selectOption("national");
  await page.getByLabel("Date").fill("2026-03-14");
  await page.getByLabel("Nombre de juges").fill("3");
  await page.getByRole("button", { name: "Créer la compétition" }).click();
}

test("G3-E2E-01 prépare une compétition kata et restaure son état", async ({
  page,
}) => {
  await page.goto("/table");
  await createCompetition(page, "Open Kata de Test");

  await expect(
    page.getByRole("heading", { name: "Compétition" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Règlements" }).click();
  await page.getByRole("button", { name: /Kata 2025-2026\s+Officiel/ }).click();
  await page
    .getByRole("button", { name: "Dupliquer pour la saison suivante" })
    .click();
  const profileName = page.getByLabel("Nom", { exact: true });
  await expect(profileName).toBeEnabled();
  await profileName.fill("Kata 2025-2026 (test)");
  await page.getByLabel("Nombre de passes de la cellule 2").fill("4");
  await page.getByLabel("Maximum").first().fill("9");
  await page.getByRole("button", { name: "Enregistrer le profil" }).click();
  await expect(page.getByLabel("Nombre de passes de la cellule 2")).toHaveValue(
    "4",
  );
  await expect(page.getByLabel("Maximum").first()).toHaveValue("9");
  await page.getByRole("button", { name: "Assigner à la compétition" }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: "docs/gates/g3/profile-editor.png",
    fullPage: false,
  });

  await page.getByRole("button", { name: /Participants/ }).click();
  await page
    .locator('input[type="file"][accept=".fff"]')
    .setInputFiles(resolve("tests/fixtures/participants-kata-utf8.fff"));
  await expect(page.getByText("3 pratiquants")).toBeVisible();
  await expect(page.getByText("MARTIN")).toBeVisible();
  await expect(page.getByText("Léa", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Ordres de passage" }).click();
  await page.getByRole("button", { name: "Tirage au sort" }).click();
  await expect(
    page.getByRole("heading", { name: "1er passage" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "2e passage" })).toBeVisible();
  await page.screenshot({
    path: "docs/gates/g3/running-orders.png",
    fullPage: false,
  });

  await page.getByRole("button", { name: "Conduite", exact: true }).click();
  await page.getByRole("button", { name: "Lancer le passage" }).click();
  await expect(page.getByLabel(/Chronomètre 00:0[1-9]/)).toBeVisible({
    timeout: 5_000,
  });
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Terminer le passage" }).click();

  await page.reload();
  await expect(page.getByText("Open Kata de Test")).toBeVisible();
  await page.getByRole("button", { name: "Reprendre" }).click();
  await page.getByRole("button", { name: /Participants/ }).click();
  await expect(page.getByText("3 pratiquants")).toBeVisible();
});

test("G3-E2E-02 importe le format FFF Windows-1252", async ({ page }) => {
  await page.goto("/table");
  await createCompetition(page, "Import WIN");
  await page.getByRole("button", { name: /Participants/ }).click();
  await page
    .locator('input[type="file"][accept=".fff"]')
    .setInputFiles(resolve("tests/fixtures/participants-kata-win.fff"));
  await expect(page.getByText("3 pratiquants")).toBeVisible();
  await expect(page.getByText("Léa", { exact: true })).toBeVisible();
});

test("G3-E2E-03 importe les équipes et signale les anomalies", async ({
  page,
}) => {
  await page.goto("/table");
  await createCompetition(page, "Open Chorégraphie de Test", "choreo");
  await page.getByRole("button", { name: /Participants/ }).click();
  const input = page.locator('input[type="file"][accept=".csv"]');
  await input.setInputFiles(
    resolve("tests/fixtures/participants-choreo-duel.csv"),
  );
  await expect(page.getByText("4 équipes")).toBeVisible();
  await expect(page.getByText("Alpha", { exact: true })).toBeVisible();
  await input.setInputFiles(
    resolve("tests/fixtures/participants-choreo-bad.csv"),
  );
  await expect(page.getByText(/capitaine unique/)).toBeVisible();
  await expect(page.getByText(/apparaît plusieurs fois/)).toBeVisible();
});

test("G3-E2E-04/10 rend l’état vide actionnable et autorise la saisie manuelle", async ({
  page,
}) => {
  await page.goto("/table");
  await createCompetition(page, "Kata vide");
  await page.getByRole("button", { name: /Participants/ }).click();
  await expect(
    page.getByRole("heading", { name: "Aucun participant" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ajouter manuellement" }).click();
  await page.getByLabel("Nom", { exact: true }).fill("SANSLICENCE");
  await page.getByLabel("Prénom").fill("Alex");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByText("Sans licence")).toBeVisible();
});
