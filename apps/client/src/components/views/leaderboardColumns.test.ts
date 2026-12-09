import { describe, expect, it } from "vitest";
import {
  formatAo,
  nextRoundButton,
  rollingWindowRounds,
  rollingWindowValues,
} from "./leaderboardColumns";

describe("rollingWindowRounds", () => {
  it("covers rounds 1–5 before the match reaches round 6, so early tables match the 5-round layout", () => {
    // Round 1 just completed (0-based round 0)
    expect(rollingWindowRounds(0)).toEqual([0, 1, 2, 3, 4]);
    expect(rollingWindowRounds(3)).toEqual([0, 1, 2, 3, 4]);
  });

  it("rolls forward with the last five completed rounds, keeping a fixed width", () => {
    // Round 16 just completed (0-based 15): window is R12–R16
    expect(rollingWindowRounds(15)).toEqual([11, 12, 13, 14, 15]);
    expect(rollingWindowRounds(299)).toEqual([295, 296, 297, 298, 299]);
  });

  it("labels the window with actual round numbers, not fixed slots", () => {
    const labels = rollingWindowRounds(15).map((round) => `R${round + 1}`);
    expect(labels).toEqual(["R12", "R13", "R14", "R15", "R16"]);
  });
});

describe("rollingWindowValues", () => {
  it("reads a truncated Endless row relative to the window's first round", () => {
    // After round 16 (0-based 15) the server ships rounds 11–15 only,
    // so the row's first entry is round 11 — the window reads it there
    expect(rollingWindowValues([21, 22, 23, 24, 25], 15)).toEqual([
      21, 22, 23, 24, 25,
    ]);
  });

  it("renders the not-yet-played slots empty before the window fills", () => {
    // Three rounds in: the row covers rounds 0–2, rounds 3–4 are empty
    expect(rollingWindowValues([10, 11, 12], 2)).toEqual([
      10, 11, 12, null, null,
    ]);
  });

  it("keeps a joiner's pre-fill nulls aligned with their rounds", () => {
    // Rounds 11–12 were pre-filled on join; the nulls stay put
    expect(rollingWindowValues([null, null, 23, 24, 25], 15)).toEqual([
      null, null, 23, 24, 25,
    ]);
  });

  it("indexes a full 5-round row by round number directly", () => {
    // The fixed-round window always starts at round 0, so a full row
    // reads unchanged
    expect(rollingWindowValues([12, 10, 14, null, 13], 3)).toEqual([
      12, 10, 14, null, 13,
    ]);
  });
});

describe("nextRoundButton", () => {
  it("always offers Next Round in an Endless match — there is no final round", () => {
    expect(nextRoundButton("endless", 0)).toEqual({
      visible: true,
      label: "Next Round",
    });
    expect(nextRoundButton("endless", 4)).toEqual({
      visible: true,
      label: "Next Round",
    });
    expect(nextRoundButton("endless", 299)).toEqual({
      visible: true,
      label: "Next Round",
    });
  });

  it("keeps the fixed-round flow: Next Round until the second-to-last round, then Final Round", () => {
    expect(nextRoundButton(5, 0)).toEqual({
      visible: true,
      label: "Next Round",
    });
    expect(nextRoundButton(5, 2)).toEqual({
      visible: true,
      label: "Next Round",
    });
    expect(nextRoundButton(5, 3)).toEqual({
      visible: true,
      label: "Final Round",
    });
  });

  it("hides the button once the fixed match's last round is reached", () => {
    // Unreachable in round_done (the room moves to game_over), but the
    // helper stays consistent with the pre-Endless label formula.
    expect(nextRoundButton(5, 4)).toEqual({
      visible: false,
      label: "Next Round",
    });
  });
});

describe("formatAo", () => {
  it("renders a pending ao (not enough solves) as an en dash", () => {
    expect(formatAo(null)).toBe("–");
  });

  it("renders a DNF ao (two or more DNFs in the window) as DNF", () => {
    expect(formatAo(0)).toBe("DNF");
  });

  it("formats a real ao like any other time", () => {
    expect(formatAo(9)).toBe("9.00");
    expect(formatAo(75.5)).toBe("1:15.50");
  });
});
