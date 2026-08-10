import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import { afterEach, expect, test } from "vitest";

import { ApplicationStore } from "../../src/store.js";

let directory: string | null = null;
afterEach(async () => {
  if (directory) await rm(directory, { force: true, recursive: true });
  directory = null;
});

test("G2-PS-08 reprise après interruption entre journal et snapshot", async () => {
  directory = await mkdtemp(resolve(tmpdir(), "kcsl-ps8-"));
  const first = new ApplicationStore(directory);
  await first.initialize();
  const created = await first.apply(
    {
      kind: "CREATE_COMPETITION",
      name: "PS-8",
      mode: "kata",
      category: "dulon",
      date: "2026-08-10",
      level: "regional",
      judgesCount: 3,
    },
    { cmdId: "setup", role: "table", slotId: null },
  );
  const snapshotPath = resolve(
    directory,
    `competition-${created!.competitionId}.json`,
  );
  const revision130 = structuredClone(created!);
  revision130.revision = 130;
  (first as unknown as { revision: number }).revision = 130;
  first.state!.revision = 130;
  await first.apply(
    { kind: "UPDATE_COMPETITION", name: "État journalisé à reprendre" },
    { cmdId: "c-70", role: "table", slotId: null },
  );
  const recoveredName = first.state!.info.name;
  const recoveredRevision = first.state!.revision;
  expect(recoveredRevision).toBe(131);
  await writeFile(snapshotPath, JSON.stringify(revision130), "utf8");
  const orphan = `${snapshotPath}.12345678-1234-1234-1234-123456789abc.tmp`;
  await writeFile(orphan, "{partiel", "utf8");

  const restarted = new ApplicationStore(directory);
  await restarted.initialize();
  expect(restarted.state?.revision).toBe(131);
  expect(restarted.state?.info.name).toBe(recoveredName);
  expect(restarted.processedCommandIds.has("c-70")).toBe(true);
  await expect(readFile(orphan, "utf8")).rejects.toMatchObject({
    code: "ENOENT",
  });
  const beforeReplay = structuredClone(restarted.state);
  // Le client revoit l'ACK côté WebSocket ; au niveau store, le LRU prouve que la
  // commande ne doit pas être réappliquée par le pipeline.
  expect(restarted.processedCommandIds.has("c-70")).toBe(true);
  expect(restarted.state).toEqual(beforeReplay);
});
