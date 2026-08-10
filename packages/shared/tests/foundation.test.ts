import { describe, expect, test } from "vitest";

import { APP_NAME } from "../src/index";

describe("shared foundation", () => {
  test("G0-FND-03 shared package exposes the application identity", () => {
    expect(APP_NAME).toBe("Kata-Choregraphie-SL");
  });
});
