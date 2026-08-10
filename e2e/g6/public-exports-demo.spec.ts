import {
  KATA_2025_2026_PROFILE,
  type Command,
  type CompetitionState,
  type Role,
  type ServerMessage,
} from "@kcsl/shared";
import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import WebSocket, { type RawData } from "ws";

class Client {
  public state: CompetitionState | null = null;
  private readonly pending = new Map<
    string,
    {
      revision: number | null;
      resolve: () => void;
      reject: (error: Error) => void;
    }
  >();
  private constructor(private readonly socket: WebSocket) {
    socket.on("message", (raw) => {
      const message = JSON.parse(raw.toString()) as ServerMessage;
      if (message.type === "WELCOME" || message.type === "STATE")
        this.state = message.state;
      if (message.type === "RESET") this.state = null;
      if (message.type === "ACK") {
        const entry = this.pending.get(message.cmdId);
        if (entry) entry.revision = message.revision;
      }
      if (message.type === "ERROR" && message.cmdId) {
        this.pending.get(message.cmdId)?.reject(new Error(message.message));
        this.pending.delete(message.cmdId);
      }
      for (const [id, entry] of this.pending) {
        if (
          entry.revision !== null &&
          (this.state?.revision ?? 0) >= entry.revision
        ) {
          entry.resolve();
          this.pending.delete(id);
        }
      }
    });
  }
  static async connect(role: Role, accessCode?: string): Promise<Client> {
    const socket = new WebSocket("ws://127.0.0.1:8420/ws");
    const client = new Client(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once("error", reject);
      const listener = (raw: RawData) => {
        const message = JSON.parse(raw.toString()) as ServerMessage;
        if (message.type === "WELCOME") {
          socket.off("message", listener);
          resolve();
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
  command(cmd: Command): Promise<void> {
    const cmdId = randomUUID();
    return new Promise((resolve, reject) => {
      this.pending.set(cmdId, { revision: null, resolve, reject });
      this.socket.send(JSON.stringify({ type: "CMD", cmdId, cmd }));
    });
  }
  close(): void {
    this.socket.close();
  }
}

test("G6-E2E-11 masque la note jusqu’à sa publication et affiche le classement live", async ({
  page: table,
  browser,
  request,
}) => {
  test.setTimeout(60_000);
  const controller = await Client.connect("table");
  await controller.command({
    kind: "CREATE_COMPETITION",
    name: "Open public Phase 6",
    mode: "kata",
    category: "dulon",
    date: "2026-03-14",
    level: "regional",
    judgesCount: 2,
  });
  await controller.command({
    kind: "ASSIGN_RULES_PROFILE",
    profile: KATA_2025_2026_PROFILE,
  });
  await controller.command({
    kind: "UPSERT_COMPETITOR",
    competitor: {
      id: "public-alex",
      lastName: "DURAND",
      firstName: "Alex",
      license: "010130022073",
      club: "PARIS ASL",
      ligue: "IDF",
      birthDate: "1998-04-12",
      sex: "M",
      nation: "FRA",
      status: "active",
    },
  });
  await controller.command({
    kind: "SET_CELL_ORDER",
    competitorId: "public-alex",
    cellIds: ["cell1", "cell2", "cell3", "cell4", "cell5", "cell6"],
  });
  await controller.command({
    kind: "SET_RUNNING_ORDER",
    run: "run1",
    entityIds: ["public-alex"],
  });
  await controller.command({
    kind: "SET_RUNNING_ORDER",
    run: "run2",
    entityIds: ["public-alex"],
  });
  const accessCode = (
    (await (await request.get("/api/qr?format=json")).json()) as {
      accessCode: string;
    }
  ).accessCode;
  const judges = await Promise.all(
    [1, 2].map(async (number) => {
      const judge = await Client.connect("judge", accessCode);
      await judge.command({
        kind: "CLAIM_SLOT",
        slotId: `judge-${number}`,
        displayName: `Juge ${number}`,
      });
      return judge;
    }),
  );
  await controller.command({ kind: "START_RUN", run: "run1" });
  await controller.command({
    kind: "START_PASSAGE",
    passageId: "p-run1-public-alex",
  });
  await controller.command({
    kind: "END_PASSAGE",
    passageId: "p-run1-public-alex",
  });
  await Promise.all(
    judges.map((judge) =>
      judge.command({
        kind: "VALIDATE_SCORESHEET",
        passageId: "p-run1-public-alex",
      }),
    ),
  );
  await controller.command({ kind: "START_RUN", run: "run2" });
  await controller.command({
    kind: "START_PASSAGE",
    passageId: "p-run2-public-alex",
  });
  for (const judge of judges) {
    for (const cellId of [
      "cell1",
      "cell2",
      "cell3",
      "cell4",
      "cell5",
      "cell6",
    ]) {
      for (const [criterionId, value] of [
        ["fluidity", 10],
        ["interpretation", 10],
        ["focus", 5],
      ] as const)
        await judge.command({
          kind: "SET_ENGAGEMENT_SCORE",
          passageId: "p-run2-public-alex",
          cellId,
          criterionId,
          value,
        });
    }
  }
  await controller.command({
    kind: "END_PASSAGE",
    passageId: "p-run2-public-alex",
  });
  await Promise.all(
    judges.map((judge) =>
      judge.command({
        kind: "VALIDATE_SCORESHEET",
        passageId: "p-run2-public-alex",
      }),
    ),
  );

  const publicContext = await browser.newContext({
    baseURL: "http://127.0.0.1:8420",
    viewport: { width: 1600, height: 900 },
  });
  const publicPage = await publicContext.newPage();
  await publicPage.goto("/public");
  await expect(
    publicPage.getByRole("heading", { name: "DURAND Alex" }),
  ).toBeVisible();
  await expect(publicPage.getByText("2e passage")).toBeVisible();
  await expect(publicPage.getByText("20,00 / 20")).toHaveCount(0);

  await table.goto("/table");
  await table.getByRole("button", { name: "Reprendre" }).click();
  await table.getByRole("button", { name: "Conduite", exact: true }).click();
  await table
    .locator(".run-tabs")
    .getByRole("button", { name: "2e passage" })
    .click();
  await table
    .getByRole("button", { name: "Publier sur l’écran public" })
    .click();
  await expect(publicPage.getByLabel("20,00 sur 20")).toBeVisible();
  await expect(
    publicPage.getByRole("row", { name: /DURAND Alex/ }),
  ).toContainText("20,00");
  await publicPage.waitForTimeout(1_200);
  await publicPage.screenshot({
    path: "docs/gates/g6/public-result.png",
    fullPage: true,
  });

  await table.getByRole("button", { name: "Exports" }).click();
  await expect(table.getByRole("heading", { name: "Exports" })).toBeVisible();
  await expect(table.getByRole("link", { name: "Exporter…" })).toHaveCount(7);
  await table.setViewportSize({ width: 1440, height: 1200 });
  await table.evaluate(() => window.scrollTo(0, 0));
  await table.screenshot({ path: "docs/gates/g6/exports.png" });
  await controller.command({
    kind: "CORRECT_SCORE",
    judgeSlotId: "judge-1",
    passageId: "p-run2-public-alex",
    patch: {
      op: "SET_ENGAGEMENT",
      cellId: "cell1",
      criterionId: "focus",
      value: 4,
    },
    reason: "Erreur de saisie confirmée avec le juge 1",
  });
  await table.getByRole("button", { name: "Journal d’audit" }).click();
  await table.getByLabel("Type d’action").selectOption("CORRECT_SCORE");
  await table.getByLabel("Rechercher").fill("confirmée");
  await expect(
    table.getByRole("cell", { name: "Correction d’une note" }),
  ).toBeVisible();
  await expect(
    table.getByRole("cell", {
      name: "Erreur de saisie confirmée avec le juge 1",
    }),
  ).toBeVisible();
  await expect(table.getByRole("button", { name: /Supprimer/ })).toHaveCount(0);
  await table.screenshot({ path: "docs/gates/g6/audit.png", fullPage: true });

  judges.forEach((judge) => judge.close());
  controller.close();
  await publicContext.close();
});

test("G6-E2E-13 lance les deux démos déterministes et restaure la compétition", async ({
  page,
  browser,
  request,
}) => {
  await page.goto("/table");
  await page.getByRole("button", { name: "Mode démo" }).click();
  await page.getByRole("button", { name: "Kata", exact: true }).click();
  await expect(
    page.getByText("Mode démo — aucune donnée officielle"),
  ).toBeVisible();
  await page.getByRole("button", { name: /Participants/ }).click();
  await expect(page.locator(".participant-card")).toHaveCount(8);
  await page.screenshot({
    path: "docs/gates/g6/demo-kata.png",
    fullPage: true,
  });

  const publicContext = await browser.newContext({
    viewport: { width: 1280, height: 720 },
  });
  const publicPage = await publicContext.newPage();
  await publicPage.goto("/public");
  await expect(
    publicPage.getByText("Mode démo — aucune donnée officielle"),
  ).toBeVisible();
  const accessCode = (
    (await (await request.get("/api/qr?format=json")).json()) as {
      accessCode: string;
    }
  ).accessCode;
  const judgeContext = await browser.newContext({
    viewport: { width: 768, height: 1024 },
  });
  const judge = await judgeContext.newPage();
  await judge.goto(`/j?code=${accessCode}`);
  await expect(
    judge.getByText("Mode démo — aucune donnée officielle"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Quitter la démo" }).click();
  await expect(page.getByText("Open public Phase 6")).toBeVisible();
  await publicContext.close();
  await judgeContext.close();
});
