import { describe, expect, it } from "vitest";
import { ROUND_OPTIONS, type RoundOption } from "@cubeclash/types";
import { parseRoundOption, roundOptionLabel } from "./settingsOptions";

describe("roundOptionLabel", () => {
  it("renders the Endless option by name", () => {
    expect(roundOptionLabel("endless")).toBe("Endless");
  });

  it("renders a round-count option as its count", () => {
    expect(roundOptionLabel(5)).toBe("5");
  });
});

describe("parseRoundOption", () => {
  it("round-trips every shared round option through its select value", () => {
    for (const option of ROUND_OPTIONS) {
      expect(parseRoundOption(String(option))).toBe(option);
    }
  });

  it("parses a numeric value back into the numeric option, not NaN", () => {
    expect(parseRoundOption("5")).toBe(5 satisfies RoundOption);
  });
});
