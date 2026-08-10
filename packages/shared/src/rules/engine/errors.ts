import type { RulesEngineErrorCode } from "../types.js";

export class RulesEngineError extends Error {
  readonly code: RulesEngineErrorCode;

  constructor(code: RulesEngineErrorCode, message: string) {
    super(message);
    this.name = "RulesEngineError";
    this.code = code;
  }
}
