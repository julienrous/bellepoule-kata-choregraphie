import {
  KATA_2025_2026_PROFILE,
  type Command,
  type CompetitionState,
} from "@kcsl/shared";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { WebSocket } from "ws";

test.use({ viewport: { width: 1440, height: 1000 } });

async function tableCommand(
  command: Command,
  port = 8420,
): Promise<CompetitionState> {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  return new Promise<CompetitionState>((resolveCommand, reject) => {
    let acknowledged = false;
    let sent = false;
    socket.once("error", reject);
    socket.once("open", () => {
      socket.send(
        JSON.stringify({ type: "HELLO", protocolVersion: 1, role: "table" }),
      );
    });
    socket.on("message", (raw) => {
      const message = JSON.parse(raw.toString()) as {
        cmdId?: string;
        state?: CompetitionState | null;
        type: string;
      };
      if (message.type === "WELCOME" && !sent) {
        sent = true;
        socket.send(
          JSON.stringify({
            type: "CMD",
            cmdId: crypto.randomUUID(),
            cmd: command,
          }),
        );
      } else if (message.type === "ACK") {
        acknowledged = true;
      } else if (message.type === "STATE" && acknowledged && message.state) {
        socket.close();
        resolveCommand(message.state);
      } else if (message.type === "ERROR") {
        reject(new Error(raw.toString()));
      }
    });
  });
}

async function snapshot(port: number): Promise<CompetitionState> {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  return new Promise<CompetitionState>((resolveSnapshot, reject) => {
    socket.once("error", reject);
    socket.once("open", () => {
      socket.send(
        JSON.stringify({ type: "HELLO", protocolVersion: 1, role: "table" }),
      );
    });
    socket.on("message", (raw) => {
      const message = JSON.parse(raw.toString()) as {
        state?: CompetitionState | null;
        type: string;
      };
      if (message.type === "WELCOME" && message.state) {
        socket.close();
        resolveSnapshot(message.state);
      }
    });
  });
}

async function startCrashServer(
  dataDirectory: string,
  crashAfterCommand?: Command["kind"],
): Promise<ChildProcess> {
  const child = spawn(
    process.execPath,
    ["packages/server/dist/standalone.js"],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        KCSL_DATA_DIR: dataDirectory,
        KCSL_PORT: "8430",
        ...(crashAfterCommand === undefined
          ? {}
          : {
              NODE_ENV: "test",
              KCSL_TEST_CRASH_COMMAND: crashAfterCommand,
              KCSL_TEST_CRASH_POINT: "after-journal-before-snapshot",
            }),
      },
      stdio: "ignore",
    },
  );
  await expect
    .poll(
      async () =>
        fetch("http://127.0.0.1:8430/api/health")
          .then((response) => response.ok)
          .catch(() => false),
      { timeout: 10_000 },
    )
    .toBe(true);
  return child;
}

async function killServer(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;
  child.kill("SIGKILL");
  await once(child, "exit");
}

async function openCompetition(page: Page): Promise<void> {
  await tableCommand({
    kind: "CREATE_COMPETITION",
    name: "Validation phase 7",
    mode: "kata",
    category: "Senior",
    date: "2026-08-10",
    level: "national",
    judgesCount: 3,
  });
  await page.goto("/table");
  await page.getByRole("button", { name: "Reprendre" }).click();
  await expect(
    page.getByRole("heading", { name: "Compétition" }),
  ).toBeVisible();
}

function expectVisibleFocus(page: Page): Promise<void> {
  return expect
    .poll(() =>
      page.evaluate(() => {
        const active = document.activeElement;
        if (!(active instanceof HTMLElement)) return false;
        const style = getComputedStyle(active);
        return (
          style.outlineStyle !== "none" &&
          Number.parseFloat(style.outlineWidth) >= 2 &&
          style.outlineColor === "rgb(20, 85, 94)"
        );
      }),
    )
    .toBe(true);
}

async function focusNext(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.keyboard.press("Tab");
    const hasTarget = await page.evaluate(() =>
      document.activeElement?.matches("button, input, select, a[href]"),
    );
    if (hasTarget) return;
  }
  throw new Error("La navigation Tab n’a atteint aucun élément interactif.");
}

test("G7-E2E-07 affiche et régénère un QR projetable avec les slots", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1250 });
  await openCompetition(page);
  await page.getByRole("button", { name: "Appairage" }).click();

  const qr = page.getByRole("img", {
    name: "QR code pour rejoindre la compétition",
  });
  await expect(qr).toBeVisible();
  const box = await qr.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(480);
  expect(box?.height).toBeGreaterThanOrEqual(480);
  await expect(page.getByText(/http:\/\/[^/]+:\d+\/j/u)).toBeVisible();
  const code = page.locator(".pairing-code");
  await expect(code).toHaveText(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/u);
  const previousCode = (await code.textContent())!;
  await expect(page.getByText("Libre")).toHaveCount(4);

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Régénérer le code" }).click();
  await expect(code).not.toHaveText(previousCode);
  await page.screenshot({ path: "docs/gates/g7/pairing.png" });
});

test("G7-PKG-04 explique en français un blocage réseau", async ({ page }) => {
  await page.route("**/api/health?selftest=1", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        selfTest: {
          reachable: false,
          error: "Délai dépassé",
          testedUrl: "http://192.0.2.1:8420/api/health",
        },
      }),
    });
  });
  await openCompetition(page);
  await page.getByRole("button", { name: "Appairage" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Le poste ne répond pas sur son adresse réseau",
  );
  await page.getByRole("link", { name: /aide pare-feu et Wi-Fi/u }).click();
  await expect(page.getByRole("heading", { name: /tablettes/u })).toBeVisible();
  await expect(page.locator("body")).toContainText("Réseau privé");
  await expect(page.locator("body")).toContainText("Isolation AP");
  await page.screenshot({
    path: "docs/gates/g7/network-help.png",
    fullPage: true,
  });
});

test("G7-A11Y-02 fournit un focus clavier visible sans impasse", async ({
  page,
}) => {
  await openCompetition(page);
  await focusNext(page);
  await expectVisibleFocus(page);
  for (let index = 0; index < 10; index += 1) {
    await focusNext(page);
    await expectVisibleFocus(page);
  }

  await page.goto("/judge");
  await focusNext(page);
  await expectVisibleFocus(page);
});

test("G7-A11Y-03 limite reduced-motion à un fondu de 150 ms", async ({
  browser,
}) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/public");
  const audit = await page.evaluate(async () => {
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div class="score-reveal is-revealing"><strong><span>X</span></strong></div>',
    );
    await new Promise((resolve) => requestAnimationFrame(resolve));
    return document.getAnimations().map((animation) => ({
      duration: Number(animation.effect?.getTiming().duration ?? 0),
      keyframes: animation.effect
        ?.getKeyframes()
        .map(({ opacity, transform }) => ({ opacity, transform })),
    }));
  });
  expect(audit.length).toBeGreaterThan(0);
  expect(audit.every(({ duration }) => duration <= 150)).toBe(true);
  expect(
    audit
      .flatMap(({ keyframes }) => keyframes ?? [])
      .every(({ transform }) => !transform),
  ).toBe(true);
  await context.close();
});

test("G7-A11Y-04 garantit les tailles tactiles juge", async ({ page }) => {
  await page.goto("/judge");
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div class="score-scale"><div></div><div><button>5</button></div></div>',
    );
  });
  const targets = page.locator(".pairing-shell button, .pairing-shell input");
  for (let index = 0; index < (await targets.count()); index += 1) {
    const box = await targets.nth(index).boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  const segment = await page.locator(".score-scale button").boundingBox();
  expect(segment?.width).toBeGreaterThanOrEqual(44);
  expect(segment?.height).toBeGreaterThanOrEqual(56);
});

test("G7-E2E-06 reprend après crash et rejoue l’outbox tablette", async ({
  browser,
}: {
  browser: Browser;
}) => {
  test.setTimeout(45_000);
  const dataDirectory = resolve(
    "test-results",
    `phase7-crash-${Date.now().toString(36)}`,
  );
  await mkdir(dataDirectory, { recursive: true });
  let server = await startCrashServer(dataDirectory);
  const context = await browser.newContext();
  try {
    let state = await tableCommand(
      {
        kind: "CREATE_COMPETITION",
        name: "Reprise après crash",
        mode: "kata",
        category: "dulon",
        date: "2026-08-10",
        level: "national",
        judgesCount: 3,
      },
      8430,
    );
    state = await tableCommand(
      { kind: "ASSIGN_RULES_PROFILE", profile: KATA_2025_2026_PROFILE },
      8430,
    );
    state = await tableCommand(
      {
        kind: "IMPORT_COMPETITORS",
        competitors: [
          {
            lastName: "MARTIN",
            firstName: "Léa",
            license: null,
            club: "PARIS ASL",
            ligue: null,
            birthDate: null,
            sex: "F",
            nation: "FRA",
          },
        ],
      },
      8430,
    );
    const competitorId = state.competitors[0]!.id;
    const cellIds =
      KATA_2025_2026_PROFILE.units.kind === "fixedCells"
        ? KATA_2025_2026_PROFILE.units.cells.map(({ id }) => id)
        : [];
    await tableCommand({ kind: "SET_CELL_ORDER", competitorId, cellIds }, 8430);
    await tableCommand(
      { kind: "SET_RUNNING_ORDER", run: "run1", entityIds: [competitorId] },
      8430,
    );
    await tableCommand({ kind: "START_RUN", run: "run1" }, 8430);
    const passageId = `p-run1-${competitorId}`;
    state = await tableCommand({ kind: "START_PASSAGE", passageId }, 8430);
    const revisionBeforeCrash = state.revision;
    const qr = (await (
      await fetch("http://127.0.0.1:8430/api/qr?format=json")
    ).json()) as { accessCode: string };

    const judge = await context.newPage();
    await judge.goto(`http://127.0.0.1:8430/j?code=${qr.accessCode}`);
    await judge.getByLabel("Votre prénom (facultatif)").fill("Camille");
    await judge.getByRole("button", { name: /Juge 1/u }).click();
    await expect(judge.getByText("MARTIN Léa")).toBeVisible();
    await judge.getByRole("button", { name: /MARTIN Léa/u }).click();
    await expect(
      judge.getByRole("heading", { name: "MARTIN Léa" }),
    ).toBeVisible();

    await killServer(server);
    await expect(judge.getByText(/Hors ligne/u)).toBeVisible();
    await judge.getByRole("button", { name: /Trajectoires/u }).click();
    await expect(judge.getByText("1 en attente")).toBeVisible();

    server = await startCrashServer(dataDirectory);
    await expect(judge.getByText(/Reconnecté|Connecté/u).first()).toBeVisible({
      timeout: 12_000,
    });
    await expect(judge.getByText("1 en attente")).toHaveCount(0);
    const recovered = await snapshot(8430);
    expect(recovered.revision).toBe(revisionBeforeCrash + 3);
    expect(
      recovered.scoresheets.find(
        (sheet) =>
          sheet.judgeSlotId === "judge-1" && sheet.passageId === passageId,
      )?.deductions,
    ).toHaveLength(1);

    await killServer(server);
    server = await startCrashServer(dataDirectory, "SUBMIT_DEDUCTION");
    await expect(judge.getByText(/Reconnecté|Connecté/u).first()).toBeVisible({
      timeout: 12_000,
    });
    await judge.getByRole("button", { name: /Posture/u }).click();
    await expect(judge.getByText(/Hors ligne/u)).toBeVisible();
    await expect(judge.getByText("1 en attente")).toBeVisible();

    server = await startCrashServer(dataDirectory);
    await expect(judge.getByText(/Reconnecté|Connecté/u).first()).toBeVisible({
      timeout: 12_000,
    });
    await expect(judge.getByText("1 en attente")).toHaveCount(0);
    const recoveredAfterJournalCrash = await snapshot(8430);
    expect(recoveredAfterJournalCrash.revision).toBe(recovered.revision + 3);
    expect(
      recoveredAfterJournalCrash.scoresheets.find(
        (sheet) =>
          sheet.judgeSlotId === "judge-1" && sheet.passageId === passageId,
      )?.deductions,
    ).toHaveLength(2);

    await judge.getByRole("button", { name: /Coordination/u }).click();
    await expect(judge.getByText("1 en attente")).toHaveCount(0);
    const recoveredAfterThirdEntry = await snapshot(8430);
    expect(recoveredAfterThirdEntry.revision).toBe(
      recoveredAfterJournalCrash.revision + 1,
    );
    expect(
      recoveredAfterThirdEntry.scoresheets.find(
        (sheet) =>
          sheet.judgeSlotId === "judge-1" && sheet.passageId === passageId,
      )?.deductions,
    ).toHaveLength(3);
    await killServer(server);
    server = await startCrashServer(dataDirectory);
    await expect(judge.getByText(/Reconnecté|Connecté/u).first()).toBeVisible({
      timeout: 12_000,
    });
    const recoveredAfterThreeCrashes = await snapshot(8430);
    expect(recoveredAfterThreeCrashes.revision).toBe(
      recoveredAfterThirdEntry.revision + 1,
    );
    expect(
      recoveredAfterThreeCrashes.scoresheets.find(
        (sheet) =>
          sheet.judgeSlotId === "judge-1" && sheet.passageId === passageId,
      )?.deductions,
    ).toHaveLength(3);

    const table = await context.newPage();
    await table.goto("http://127.0.0.1:8430/table");
    await expect(
      table.getByText("Reprendre la compétition en cours"),
    ).toBeVisible();
    await table.getByRole("button", { name: "Reprendre" }).click();
    await expect(table.getByText("Reprise après crash")).toBeVisible();
  } finally {
    await context.close();
    await killServer(server);
    await rm(dataDirectory, { force: true, recursive: true });
  }
});
