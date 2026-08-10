import { expect, test, type Browser, type Page } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 800 } });

async function prepareKata(page: Page): Promise<{ accessCode: string }> {
  await page.goto("/table");
  await page.getByRole("button", { name: "Nouvelle compétition" }).click();
  await page.getByLabel("Nom de la compétition").fill("Open Kata Phase 4");
  await page.getByLabel("Niveau").selectOption("national");
  await page.getByLabel("Date").fill("2026-03-14");
  await page.getByLabel("Nombre de juges").fill("3");
  await page.getByRole("button", { name: "Créer la compétition" }).click();
  await page.getByRole("button", { name: "Règlements" }).click();
  await page.getByRole("button", { name: /Kata 2025-2026\s+Officiel/ }).click();
  await page.getByRole("button", { name: "Assigner à la compétition" }).click();
  await page.getByRole("button", { name: /Participants/ }).click();
  await page.getByRole("button", { name: "Ajouter manuellement" }).click();
  await page.getByLabel("Nom", { exact: true }).fill("MARTIN");
  await page.getByLabel("Prénom").fill("Léa");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await page.getByRole("button", { name: "Ordres de passage" }).click();
  await page.getByRole("button", { name: "Tirage au sort" }).click();
  await expect(page.getByRole("button", { name: "2 Conduite" })).toBeEnabled();
  await page.getByRole("button", { name: "Conduite", exact: true }).click();
  await page.getByRole("button", { name: "Lancer le passage" }).click();
  const qr = await page.request.get("/api/qr?format=json");
  return (await qr.json()) as { accessCode: string };
}

async function pair(
  browser: Browser,
  accessCode: string,
  path: "/j" | "/president",
  name: string,
  judgeNumber = 1,
) {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:8420",
    hasTouch: true,
    viewport: { width: 768, height: 1024 },
  });
  const page = await context.newPage();
  await page.goto(`${path}?code=${accessCode}`);
  if (path === "/j" && name === "Camille")
    await page.screenshot({
      path: "docs/gates/g4/pairing-slots.png",
      fullPage: true,
    });
  await page.getByLabel("Votre prénom (facultatif)").fill(name);
  await page
    .getByRole("button", {
      name:
        path === "/president"
          ? /Président.*Disponible/
          : new RegExp(`Juge ${judgeNumber}.*Disponible`),
    })
    .click();
  await expect(
    page.getByText(
      path === "/president"
        ? `Président — ${name}`
        : `Juge ${judgeNumber} — ${name}`,
    ),
  ).toBeVisible();
  return { context, page };
}

test("G4-E2E-03/04 saisit un retrait tactile et garde le signalement carton local", async ({
  browser,
  page: table,
}) => {
  const { accessCode } = await prepareKata(table);
  const judge = await pair(browser, accessCode, "/j", "Camille");
  await judge.page.getByRole("button", { name: "Lancer la saisie" }).click();
  await expect(
    judge.page.getByRole("heading", { name: "MARTIN Léa" }),
  ).toBeVisible();
  await judge.page.getByRole("button", { name: /Forme.*-1,5/ }).click();
  await expect(
    judge.page.getByRole("button", { name: /Forme.*-1,5.*×1/ }),
  ).toBeVisible();
  const formDeduction = judge.page
    .locator(".deduction-button")
    .filter({ hasText: "Forme" });
  for (let count = 2; count <= 9; count += 1) {
    await formDeduction.click();
    await expect(formDeduction).toContainText(`×${count}`);
  }
  await expect(judge.page.getByText("0 (plancher atteint)")).toBeVisible();
  await expect(formDeduction).toBeEnabled();
  await judge.page
    .getByRole("button", { name: "Annuler le dernier retrait" })
    .click();
  await expect(formDeduction).toContainText("×8");
  const preciseRemoval = judge.page
    .locator(".deduction-log > button")
    .filter({ hasText: "Forme" })
    .first();
  await expect(preciseRemoval).toBeEnabled();
  await preciseRemoval.click();
  await expect(formDeduction).toContainText("×7");
  await judge.page.getByRole("button", { name: /Carton ROUGE/ }).click();
  await judge.page
    .getByRole("button", { name: /Carton ROUGE.*Confirmer/ })
    .click();
  await expect(
    judge.page.getByRole("button", { name: /Carton ROUGE.*Signalé/ }),
  ).toBeVisible();
  await judge.page
    .getByRole("button", { name: "Récapitulatif", exact: true })
    .click();
  await expect(judge.page.getByText(/Vous avez signalé/)).toContainText(
    "carton rouge",
  );

  table.once("dialog", (dialog) => void dialog.accept());
  await table.getByRole("button", { name: "Terminer le passage" }).click();
  await expect(
    judge.page.getByRole("button", { name: "Valider mes notes" }),
  ).toBeEnabled();
  await judge.page.getByRole("button", { name: "Valider mes notes" }).click();
  await expect(judge.page.getByText(/Notes validées/)).toBeVisible();
  await judge.context.close();
});

test("G4-E2E-05 permet au président de valider et d’ajouter un carton libre", async ({
  browser,
  page: table,
}) => {
  const { accessCode } = await prepareKata(table);
  const president = await pair(browser, accessCode, "/president", "Solène");

  await table.getByLabel("Carton").check();
  await table.getByLabel("Sanction").selectOption("missedGesture");
  await table.getByRole("button", { name: "Proposer" }).click();
  await expect(
    president.page.getByText("Oubli d'un geste imposé au sein d'une cellule"),
  ).toBeVisible();
  await president.page
    .getByRole("button", { name: "Valider", exact: true })
    .click();
  await expect(
    president.page.getByText("Aucun carton en attente"),
  ).toBeVisible();

  await president.page
    .getByRole("button", { name: "+ Ajouter un carton" })
    .click();
  await president.page.screenshot({
    path: "docs/gates/g4/president-custom-card.png",
    fullPage: true,
  });
  await president.page.getByRole("button", { name: "Rouge" }).click();
  await president.page
    .getByRole("textbox", { name: "Libellé" })
    .fill("Comportement dangereux hors passage");
  await president.page
    .getByRole("button", { name: "Ajouter le carton" })
    .click();
  await expect(
    president.page.getByRole("heading", { name: "Ajouter un carton" }),
  ).toBeHidden();
  await expect(
    table.getByText("Comportement dangereux hors passage"),
  ).toBeVisible();
  await president.context.close();
});

test("G4-E2E-01 conserve et rejoue une saisie pendant une coupure réseau", async ({
  browser,
  page: table,
}) => {
  const { accessCode } = await prepareKata(table);
  const judge = await pair(browser, accessCode, "/j", "Claire");
  await expect(table.getByLabel("Présence du jury")).toContainText(
    "Juge 1 · Claire",
  );
  await judge.page.getByRole("button", { name: "Lancer la saisie" }).click();

  await judge.context.setOffline(true);
  await expect(judge.page.getByRole("status")).toContainText(
    "Hors ligne — vos saisies sont conservées",
  );
  await judge.page.getByRole("button", { name: /Coordination.*-0,5/ }).click();
  await expect(judge.page.getByRole("status")).toContainText("1 en attente");
  await expect(
    table.getByLabel("Présence du jury").getByText(/Juge 1/),
  ).toHaveClass(/offline/);

  await judge.context.setOffline(false);
  await expect(judge.page.getByRole("status")).toContainText(
    /Reconnecté|Connecté/,
  );
  await expect(judge.page.getByRole("status")).not.toContainText("en attente");
  await expect(
    judge.page.getByRole("button", { name: /Coordination.*-0,5.*×1/ }),
  ).toBeVisible();
  await expect(
    table.getByLabel("Présence du jury").getByText(/Juge 1/),
  ).toHaveClass(/online/);
  await judge.context.close();
});

test("G4-E2E-02 reprend un slot hors ligne et invalide l’ancienne tablette", async ({
  browser,
  page: table,
}) => {
  const { accessCode } = await prepareKata(table);
  const first = await pair(browser, accessCode, "/j", "Camille");
  await first.context.setOffline(true);
  await expect(
    table.getByLabel("Présence du jury").getByText(/Juge 1/),
  ).toHaveClass(/offline/);

  const replacementContext = await browser.newContext({
    baseURL: "http://127.0.0.1:8420",
    hasTouch: true,
    viewport: { width: 768, height: 1024 },
  });
  const replacement = await replacementContext.newPage();
  await replacement.goto(`/j?code=${accessCode}`);
  await replacement.getByLabel("Votre prénom (facultatif)").fill("Maxime");
  replacement.once("dialog", (dialog) => void dialog.accept());
  await replacement
    .getByRole("button", { name: /Juge 1.*Occupé.*Reprendre ce slot/ })
    .click();
  await expect(replacement.getByText("Juge 1 — Maxime")).toBeVisible();

  await first.context.setOffline(false);
  await expect(
    first.page.getByRole("heading", { name: "Rejoindre la compétition" }),
  ).toBeVisible();
  await expect(
    first.page.getByText(/session de cette tablette n’est plus valide/),
  ).toBeVisible();
  await expect(table.getByLabel("Présence du jury")).toContainText(
    "Juge 1 · Maxime",
  );
  await first.context.close();
  await replacementContext.close();
});

test("G4-E2E-06/07 impose la complétude du second passage puis verrouille la feuille", async ({
  browser,
  page: table,
}) => {
  const { accessCode } = await prepareKata(table);
  const judge = await pair(browser, accessCode, "/j", "Camille");

  table.once("dialog", (dialog) => void dialog.accept());
  await table.getByRole("button", { name: "Terminer le passage" }).click();
  await table
    .locator(".run-tabs")
    .getByRole("button", { name: "2e passage" })
    .click();
  await table.getByRole("button", { name: "Lancer le passage" }).click();
  await judge.page.getByRole("button", { name: "2e passage" }).click();
  await judge.page.getByRole("button", { name: "Lancer la saisie" }).click();

  for (let cell = 0; cell < 6; cell += 1) {
    const scales = judge.page.locator(".score-scale");
    const criteriaCount = cell === 5 ? 2 : 3;
    for (let criterion = 0; criterion < criteriaCount; criterion += 1) {
      const zero = scales
        .nth(criterion)
        .getByRole("button", { name: "0", exact: true });
      await zero.click();
      await expect(zero).toHaveAttribute("aria-pressed", "true");
    }
    if (cell < 5)
      await judge.page
        .getByRole("button", { name: "Cellule suivante" })
        .click();
  }
  await judge.page.getByRole("button", { name: "Récapitulatif" }).click();
  await expect(
    judge.page.getByRole("button", { name: "Valider mes notes" }),
  ).toBeDisabled();
  await expect(
    judge.page.getByText("1 critère non renseigné en cellule 6 — forme 6"),
  ).toBeVisible();
  await judge.page
    .getByRole("button", { name: /Cellule 6.*valeur.*manquante/ })
    .click();
  const lastScale = judge.page.locator(".score-scale").nth(2);
  await lastScale.getByRole("button", { name: "0", exact: true }).click();
  await judge.page.getByRole("button", { name: "Récapitulatif" }).click();
  await expect(
    judge.page.getByText("Le passage n’est pas terminé"),
  ).toBeVisible();

  table.once("dialog", (dialog) => void dialog.accept());
  await table.getByRole("button", { name: "Terminer le passage" }).click();
  await expect(
    judge.page.getByRole("button", { name: "Valider mes notes" }),
  ).toBeEnabled();
  await judge.page.getByRole("button", { name: "Valider mes notes" }).click();
  await expect(judge.page.getByText(/Notes validées/)).toBeVisible();

  await table.getByRole("button", { name: "Résultats", exact: true }).click();
  await table
    .getByLabel("Feuille")
    .selectOption({ label: "MARTIN Léa · judge-1 · run2" });
  await table.getByLabel("Cellule").selectOption("cell6");
  await table.getByLabel("Critère à corriger").selectOption("focus");
  await table.getByLabel("Nouvelle valeur").fill("1");
  await table
    .getByLabel("Motif obligatoire")
    .fill("Erreur de saisie constatée avec le juge 1 — 1 annoncé oralement.");
  await table.getByRole("button", { name: "Appliquer la correction" }).click();
  await expect(table.getByText("1 correction tracée")).toBeVisible();

  await judge.page
    .getByRole("button", { name: "Corriger mes saisies" })
    .click();
  await expect(
    judge.page.locator(".score-scale button").first(),
  ).toBeDisabled();
  await judge.context.close();
});
