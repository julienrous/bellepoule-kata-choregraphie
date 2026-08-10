import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import type { Command, CompetitionState, Role } from "@kcsl/shared";

import { startServer, type RunningServer } from "../../src/index.js";

export class ScenarioEnvironment {
  private constructor(
    public readonly directory: string,
    public readonly server: RunningServer,
  ) {}

  public static async start(port: number): Promise<ScenarioEnvironment> {
    const directory = await mkdtemp(resolve(tmpdir(), "kcsl-ps-"));
    const server = await startServer({
      dataDirectory: directory,
      frontendMode: "test",
      startPort: port,
      endPort: port,
    });
    return new ScenarioEnvironment(directory, server);
  }

  public async apply(
    cmd: Command,
    cmdId: string,
    role: Role = "table",
    slotId: string | null = null,
  ): Promise<CompetitionState | null> {
    return this.server.store.apply(cmd, { cmdId, role, slotId });
  }

  public setRevision(revision: number): void {
    if (this.server.store.state) this.server.store.state.revision = revision;
    (this.server.store as unknown as { revision: number }).revision = revision;
  }

  public async journal(): Promise<Array<Record<string, unknown>>> {
    const state = this.server.store.state;
    if (!state) return [];
    const text = await readFile(
      resolve(this.directory, `events-${state.competitionId}.jsonl`),
      "utf8",
    );
    return text
      .split(/\r?\n/u)
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>);
  }

  public async close(): Promise<void> {
    await this.server.close();
    await rm(this.directory, { force: true, recursive: true });
  }
}
