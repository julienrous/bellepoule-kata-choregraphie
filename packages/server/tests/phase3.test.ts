import { KATA_2025_2026_PROFILE } from "@kcsl/shared";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { ApplicationStore } from "../src/store.js";
import type { CommandError } from "../src/store.js";

const directories: string[] = [];

async function store(): Promise<ApplicationStore> {
  const directory = await mkdtemp(resolve(tmpdir(), "kcsl-phase3-"));
  directories.push(directory);
  const value = new ApplicationStore(directory);
  await value.initialize();
  return value;
}

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe("phase 3 table state", () => {
  test("persists preparation commands and restores the full snapshot", async () => {
    const value = await store();
    const apply = async (cmd: Parameters<ApplicationStore["apply"]>[0]) =>
      value.apply(cmd, { cmdId: randomUUID(), role: "table", slotId: null });
    await apply({
      kind: "CREATE_COMPETITION",
      name: "Open Kata de Test",
      mode: "kata",
      category: "dulon",
      date: "2026-03-14",
      level: "national",
      judgesCount: 3,
    });
    await apply({
      kind: "ASSIGN_RULES_PROFILE",
      profile: KATA_2025_2026_PROFILE,
    });
    await apply({
      kind: "IMPORT_COMPETITORS",
      competitors: [
        {
          lastName: "MARTIN",
          firstName: "Léa",
          license: "010130025512",
          club: "PARIS ASL",
          ligue: "IDF",
          birthDate: "2001-09-03",
          sex: "F",
          nation: "FRA",
        },
      ],
    });
    const competitorId = value.state!.competitors[0]!.id;
    await apply({
      kind: "SET_DECLARED_CONNECTIONS",
      competitorId,
      afterCellIds: ["cell1", "cell2", "cell3", "cell4", "cell5"],
    });
    await apply({
      kind: "SET_RUNNING_ORDER",
      run: "run1",
      entityIds: [competitorId],
    });
    await apply({
      kind: "SET_RUNNING_ORDER",
      run: "run2",
      entityIds: [competitorId],
    });

    const snapshot = JSON.parse(
      await readFile(
        resolve(
          value.dataDirectory,
          `competition-${value.state!.competitionId}.json`,
        ),
        "utf8",
      ),
    ) as typeof value.state;
    expect(snapshot?.competitors[0]?.firstName).toBe("Léa");
    expect(snapshot?.declaredConnections[competitorId]).toHaveLength(5);
    expect(snapshot?.passages.map(({ id }) => id)).toEqual([
      `p-run1-${competitorId}`,
      `p-run2-${competitorId}`,
    ]);

    const restored = new ApplicationStore(value.dataDirectory);
    await restored.initialize();
    expect(restored.state).toEqual(value.state);
  });

  test("protects official profiles and duplicates them as editable copies", async () => {
    const value = await store();
    await expect(
      value.deleteProfile(KATA_2025_2026_PROFILE.id),
    ).rejects.toEqual(
      expect.objectContaining<Partial<CommandError>>({
        code: "ROLE_FORBIDDEN",
      }),
    );
    const duplicate = await value.duplicateProfile(KATA_2025_2026_PROFILE.id);
    expect(duplicate.builtin).toBe(false);
    expect(duplicate.id).not.toBe(KATA_2025_2026_PROFILE.id);
    expect(value.profiles.get(duplicate.id)?.profile.name).toContain("copie");
  });
});
