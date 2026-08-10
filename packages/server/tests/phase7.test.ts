import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { promisify } from "node:util";

import { afterEach, describe, expect, test } from "vitest";

import { selectLanIp, startServer, type RunningServer } from "../src/server.js";
import { ApplicationStore } from "../src/store.js";

const execFileAsync = promisify(execFile);
const repositoryRoot = resolve(import.meta.dirname, "../../..");
const runningServers: RunningServer[] = [];
const directories: string[] = [];

test("G7-PKG-04 privilégie le LAN physique aux interfaces virtuelles", () => {
  expect(
    selectLanIp({
      Tailscale: [
        {
          address: "100.97.159.115",
          cidr: "100.97.159.115/32",
          family: "IPv4",
          internal: false,
          mac: "00:00:00:00:00:00",
        },
      ],
      "vEthernet (WSL)": [
        {
          address: "172.19.192.1",
          cidr: "172.19.192.1/20",
          family: "IPv4",
          internal: false,
          mac: "00:15:5d:c2:eb:6b",
        },
      ],
      Ethernet: [
        {
          address: "192.168.1.10",
          cidr: "192.168.1.10/24",
          family: "IPv4",
          internal: false,
          mac: "2c:f0:5d:82:e9:be",
        },
      ],
    }),
  ).toBe("192.168.1.10");
});

afterEach(async () => {
  await Promise.all(runningServers.splice(0).map((server) => server.close()));
  await Promise.all(
    directories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

function luminance(hex: string): number {
  const channels = hex
    .slice(1)
    .match(/.{2}/gu)!
    .map((channel) => Number.parseInt(channel, 16) / 255)
    .map((channel) =>
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
    );
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
    (left, right) => right - left,
  );
  return (lighter! + 0.05) / (darker! + 0.05);
}

describe("phase seven packaging and hardening", () => {
  test("G7-PKG-04 exposes a LAN self-test and a useful failure", async () => {
    const reachable = await startServer({
      frontendMode: "test",
      lanIp: "127.0.0.1",
    });
    runningServers.push(reachable);
    const successResponse = await fetch(
      `${reachable.origin}/api/health?selftest=1`,
    );
    expect(await successResponse.json()).toMatchObject({
      ok: true,
      selfTest: {
        reachable: true,
        testedUrl: `${reachable.origin}/api/health`,
      },
    });

    const unreachable = await startServer({
      frontendMode: "test",
      lanIp: "192.0.2.1",
      startPort: 8421,
      endPort: 8421,
      selfTestTimeoutMs: 25,
    });
    runningServers.push(unreachable);
    const failureResponse = await fetch(
      `${unreachable.origin}/api/health?selftest=1`,
    );
    const failure = (await failureResponse.json()) as {
      selfTest: { error?: string; reachable: boolean; testedUrl: string };
    };
    expect(failure.selfTest).toMatchObject({
      reachable: false,
      testedUrl: "http://192.0.2.1:8421/api/health",
    });
    expect(failure.selfTest.error).toBeTruthy();
  });

  test("G7-E2E-07 serves a large PNG QR and an unambiguous code", async () => {
    const server = await startServer({ frontendMode: "test" });
    runningServers.push(server);
    const metadataResponse = await fetch(`${server.origin}/api/qr?format=json`);
    const metadata = (await metadataResponse.json()) as {
      accessCode: string;
      url: string;
    };
    expect(metadata.accessCode).toMatch(
      /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/u,
    );
    expect(metadata.url).toContain(`/j?code=${metadata.accessCode}`);

    const pngResponse = await fetch(`${server.origin}/api/qr`);
    const png = Buffer.from(await pngResponse.arrayBuffer());
    expect(pngResponse.headers.get("content-type")).toContain("image/png");
    expect(png.subarray(0, 8)).toEqual(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    );
    expect(png.readUInt32BE(16)).toBeGreaterThanOrEqual(480);
    expect(png.readUInt32BE(20)).toBeGreaterThanOrEqual(480);
  });

  test("G7-E2E-06 restores tablet bindings and processed commands", async () => {
    const directory = await mkdtemp(resolve(tmpdir(), "kcsl-phase7-crash-"));
    directories.push(directory);
    const first = new ApplicationStore(directory);
    await first.initialize();
    const token = await first.createToken("judge");
    await first.bindToken(token, { role: "judge", slotId: "judge-1" });
    await first.apply(
      {
        kind: "CREATE_COMPETITION",
        name: "Reprise G7",
        mode: "kata",
        category: "Senior",
        date: "2026-08-10",
        level: "national",
        judgesCount: 3,
      },
      { cmdId: "persisted-command", role: "table", slotId: null },
    );

    const restarted = new ApplicationStore(directory);
    await restarted.initialize();
    expect(restarted.tokens.get(token)).toEqual({
      role: "judge",
      slotId: "judge-1",
    });
    expect(restarted.processedCommandIds.has("persisted-command")).toBe(true);
    expect(restarted.state?.info.name).toBe("Reprise G7");
  });

  test("G7-E2E-06 rejoue une commande journalisée avant le snapshot", async () => {
    const directory = await mkdtemp(resolve(tmpdir(), "kcsl-phase7-wal-"));
    directories.push(directory);
    const first = new ApplicationStore(directory);
    await first.initialize();
    const state = await first.apply(
      {
        kind: "CREATE_COMPETITION",
        name: "Avant crash",
        mode: "kata",
        category: "Senior",
        date: "2026-08-10",
        level: "national",
        judgesCount: 3,
      },
      { cmdId: "committed", role: "table", slotId: null },
    );
    const eventPath = resolve(
      directory,
      `events-${state!.competitionId}.jsonl`,
    );
    const existingEvents = await readFile(eventPath, "utf8");
    await writeFile(
      eventPath,
      `${existingEvents}${JSON.stringify({
        atMs: Date.now(),
        revision: state!.revision + 1,
        cmdId: "pending-after-journal",
        role: "table",
        slotId: null,
        cmd: { kind: "UPDATE_COMPETITION", name: "Après rejeu" },
      })}\n`,
      "utf8",
    );
    const orphan = resolve(
      directory,
      "competition-orphan.json.12345678-1234-1234-1234-123456789abc.tmp",
    );
    await writeFile(orphan, "incomplet", "utf8");

    const restarted = new ApplicationStore(directory);
    await restarted.initialize();
    expect(restarted.processedCommandIds.has("committed")).toBe(true);
    expect(restarted.processedCommandIds.has("pending-after-journal")).toBe(
      false,
    );
    await expect(readFile(orphan, "utf8")).rejects.toMatchObject({
      code: "ENOENT",
    });

    const recovered = await restarted.apply(
      { kind: "UPDATE_COMPETITION", name: "Après rejeu" },
      { cmdId: "pending-after-journal", role: "table", slotId: null },
    );
    expect(recovered?.info.name).toBe("Après rejeu");
  });

  test("G7-A11Y-01 keeps every informative token pair above 4.5:1", async () => {
    const css = await readFile(
      resolve(repositoryRoot, "packages/frontend/src/styles/tokens.css"),
      "utf8",
    );
    const tokens = Object.fromEntries(
      [...css.matchAll(/(--[\w-]+):\s*(#[\da-f]{6})/giu)].map((match) => [
        match[1]!,
        match[2]!,
      ]),
    );
    const pairs = [
      ["--ink", "--paper"],
      ["--ink", "--porcelain"],
      ["--ink", "--paper-sunken"],
      ["--ink-2", "--paper"],
      ["--ink-2", "--porcelain"],
      ["--accent", "--paper"],
      ["--porcelain", "--accent"],
      ["--card-yellow-deep", "--card-yellow-tint"],
      ["--card-red-deep", "--card-red-tint"],
      ["--porcelain", "--card-red-deep"],
      ["--porcelain", "--card-black"],
      ["--card-green-deep", "--card-green-tint"],
      ["--status-wait-deep", "--status-wait-tint"],
      ["--run1-deep", "--run1-bg"],
      ["--run2-deep", "--run2-bg"],
    ] as const;
    for (const [foreground, background] of pairs) {
      expect(
        contrast(tokens[foreground]!, tokens[background]!),
        `${foreground} on ${background}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(tokens["--ink-3"]!, tokens["--paper"]!)).toBeLessThan(4.5);
  });

  test("G7-PKG-01/05 configures four release artifacts without native modules", async () => {
    const builder = await readFile(
      resolve(repositoryRoot, "electron-builder.yml"),
      "utf8",
    );
    expect(builder).toMatch(/target:\s*nsis/u);
    expect(builder).toMatch(/target:\s*portable/u);
    expect(builder).toMatch(/target:\s*AppImage/u);
    expect(builder).toMatch(/target:\s*deb/u);
    expect(builder).toContain("installer.nsh");

    const release = await readFile(
      resolve(repositoryRoot, ".github/workflows/release.yml"),
      "utf8",
    );
    expect(release).toContain("smoke:release");
    expect(release).toContain("50 * 1024 * 1024");

    await execFileAsync(process.execPath, ["scripts/check-no-native.mjs"], {
      cwd: repositoryRoot,
    });
    for (const name of ["LICENSE", "LICENSE.md", "LICENSE.txt"]) {
      await expect(readFile(resolve(repositoryRoot, name))).rejects.toThrow();
    }
  });
});
