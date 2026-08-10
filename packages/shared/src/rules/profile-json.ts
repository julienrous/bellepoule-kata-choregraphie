import { ZodError } from "zod";

import { parseRulesProfile } from "./schemas.js";
import { RULES_PROFILE_SCHEMA_VERSION, type RulesProfile } from "./types.js";

export class ProfileImportError extends Error {
  public override readonly cause: unknown;

  public constructor(message: string, cause?: unknown) {
    super(message);
    this.name = "ProfileImportError";
    this.cause = cause;
  }
}

function migrateProfile(value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return value;
  }
  const profile = value as Record<string, unknown>;
  const version = profile.schemaVersion;
  if (typeof version !== "number" || !Number.isInteger(version)) {
    return value;
  }
  if (version > RULES_PROFILE_SCHEMA_VERSION) {
    throw new ProfileImportError(
      "Ce profil utilise une version de schéma plus récente que cette application.",
    );
  }
  if (version === 0) {
    return { ...profile, schemaVersion: RULES_PROFILE_SCHEMA_VERSION };
  }
  return value;
}

export function importRulesProfile(serialized: string): RulesProfile {
  let value: unknown;
  try {
    value = JSON.parse(serialized) as unknown;
  } catch (error) {
    throw new ProfileImportError("Le profil de règlement est invalide.", error);
  }
  try {
    return parseRulesProfile(migrateProfile(value));
  } catch (error) {
    if (error instanceof ProfileImportError) {
      throw error;
    }
    throw new ProfileImportError(
      "Le profil de règlement est invalide.",
      error instanceof ZodError ? error.issues : error,
    );
  }
}

export function exportRulesProfile(profile: RulesProfile): string {
  try {
    parseRulesProfile(profile);
  } catch (error) {
    throw new ProfileImportError(
      "Le profil de règlement est invalide.",
      error instanceof ZodError ? error.issues : error,
    );
  }
  return JSON.stringify(profile, null, 2);
}
