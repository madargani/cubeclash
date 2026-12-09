import { describe, expect, it } from "vitest";
import type { Room } from "./types/index.ts";
import {
  addResult,
  createRoom,
  incrementRound,
  startGame,
  updateSettings,
} from "./rooms.js";
import { snapshotOf } from "./snapshot.js";
import { ENDLESS_SETTINGS } from "./fixtures.js";

// A solo Endless room whose host has recorded `solves` through the
// store: one result per round, the round counter advancing with each.
function soloRoom(solves: number[]): Room {
  const room = createRoom("Solo");
  expect(updateSettings(room.id, ENDLESS_SETTINGS)).toBe(true);
  startGame(room.id);
  for (const solve of solves) {
    addResult(room.id, room.hostMemberId, solve);
    incrementRound(room.id);
  }
  return room;
}

// The same room, but with mid-game-join pre-fill nulls in the row
// (design D5). Pre-fills exist in real rooms only through join_room's
// raw row initialization — the store's addResult records real solves —
// so this fixture builds the row directly.
function soloRoomWithPreFills(solves: (number | null)[]): Room {
  const room = createRoom("Solo");
  expect(updateSettings(room.id, ENDLESS_SETTINGS)).toBe(true);
  startGame(room.id);
  room.results.set(room.hostMemberId, [...solves]);
  room.round = Math.max(solves.length - 1, 0);
  return room;
}

function hostEntry(room: Room) {
  const entry = snapshotOf(room).leaderboard.find(
    (candidate) => candidate.name === "Solo",
  );
  expect(entry).toBeDefined();
  return entry!;
}

describe("ao5", () => {
  it("averages the last five solves without the best and worst", () => {
    // [12, 10, 14, 11, 13]: drop the best 10 and the worst 14
    // → (11 + 12 + 13) / 3 = 12
    const entry = hostEntry(soloRoom([12, 10, 14, 11, 13]));
    expect(entry.ao5).toBe(12);
    expect(entry.ao12).toBeNull();
    expect(entry.ao100).toBeNull();
  });

  it("takes the last five entries of the row, not the first", () => {
    // Window is [1, 1, 1, 50, 60]: the opening 100 is long gone; drop
    // the best 1 and the worst 60 → (1 + 1 + 50) / 3
    const entry = hostEntry(soloRoom([100, 1, 1, 1, 1, 50, 60]));
    expect(entry.ao5).toBeCloseTo(52 / 3, 10);
  });
});

describe("ao12", () => {
  it("averages the last twelve solves without the best and worst", () => {
    // Whole row is the window: drop the best 3 and the worst 25
    // → (5 + 7 + … + 23) / 10 = 140 / 10 = 14
    const entry = hostEntry(
      soloRoom([5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 3]),
    );
    expect(entry.ao12).toBe(14);

    // Same row, the five-solve window: [19, 21, 23, 25, 3], drop 3
    // and 25 → (19 + 21 + 23) / 3 = 21
    expect(entry.ao5).toBe(21);
  });

  it("stays pending until the twelfth solve", () => {
    // Eleven solves: one short of the window
    const entry = hostEntry(
      soloRoom([5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25]),
    );
    expect(entry.ao12).toBeNull();
  });

  it("ages solves out of the window as it fills", () => {
    // The opening 5 drops out: window is [7, 9, …, 25, 3, 30]; drop
    // the best 3 and the worst 30 → (7 + 9 + … + 25) / 10 = 160 / 10
    const entry = hostEntry(
      soloRoom([5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 3, 30]),
    );
    expect(entry.ao12).toBe(16);
  });
});

describe("ao100", () => {
  it("averages the last hundred solves without the five best and five worst", () => {
    // Solve times 1..100: dropping 1–5 and 96–100 leaves 6..95,
    // summing to (6 + 95) · 90 / 2 = 4545 → 4545 / 90 = 50.5
    const solves = Array.from({ length: 100 }, (_, index) => index + 1);
    expect(hostEntry(soloRoom(solves)).ao100).toBe(50.5);
  });

  it("stays pending until the hundredth solve", () => {
    const solves = Array.from({ length: 99 }, (_, index) => index + 1);
    expect(hostEntry(soloRoom(solves)).ao100).toBeNull();
  });
});

describe("DNF propagation", () => {
  it("drops a single DNF as the worst solve in the window", () => {
    // [20, 0, 24, 21, 23]: the 0 is a DNF, ranked behind every real
    // time; drop it and the best 20 → (21 + 23 + 24) / 3
    const entry = hostEntry(soloRoom([20, 0, 24, 21, 23]));
    expect(entry.ao5).toBeCloseTo(68 / 3, 10);
  });

  it("drops a single DNF among the five worst of an ao100", () => {
    // Solve times 2..100 plus one DNF: the trim drops 2–6 and
    // 97–100 + the DNF, leaving 7..96, summing to
    // (7 + 96) · 90 / 2 = 4635 → 4635 / 90 = 51.5
    const solves = [
      ...Array.from({ length: 99 }, (_, index) => index + 2),
      0,
    ];
    expect(hostEntry(soloRoom(solves)).ao100).toBe(51.5);
  });

  it("marks the ao as a DNF when two solves in the window are DNFs", () => {
    const entry = hostEntry(soloRoom([20, 0, 24, 0, 23]));
    expect(entry.ao5).toBe(0);
  });

  it("marks an ao12 as a DNF on two DNFs in the window", () => {
    const solves = [10, 10, 10, 10, 10, 10, 10, 0, 10, 10, 0, 10];
    expect(hostEntry(soloRoom(solves)).ao12).toBe(0);
  });

  it("marks an ao100 as a DNF on two DNFs in the window", () => {
    const solves = [
      ...Array.from({ length: 98 }, (_, index) => index + 1),
      0,
      0,
    ];
    expect(hostEntry(soloRoom(solves)).ao100).toBe(0);
  });
});

describe("DNF as -1 (the client's inspection-timeout wire value)", () => {
  // useStackmat never sets a time when inspection runs out: the client
  // submits its untouched finalTime of -1, so real DNFs arrive as -1,
  // not 0. Any non-positive time is a DNF.
  it("ranks a -1 DNF behind every real solve, not ahead as the best", () => {
    // [5, -1, 9, 11, 13]: the -1 is a DNF, ranked behind every real
    // time; drop it and the best 5 → (9 + 11 + 13) / 3 = 11
    const entry = hostEntry(soloRoom([5, -1, 9, 11, 13]));
    expect(entry.ao5).toBe(11);
  });

  it("marks the ao as a DNF on two -1 DNFs in the window", () => {
    // Two DNFs → the ao itself is a DNF, represented as 0 on the wire
    const entry = hostEntry(soloRoom([20, -1, 24, -1, 23]));
    expect(entry.ao5).toBe(0);
  });

  it("mixes 0 and -1 DNFs under one non-positive convention", () => {
    const entry = hostEntry(soloRoom([20, 0, 24, -1, 23]));
    expect(entry.ao5).toBe(0);
  });

  it("trims a -1 DNF out of a rolling window as it slides", () => {
    // Window is [1, 1, 1, 50, -1]: the DNF ranks worst, so the trim
    // drops it and the best 1 → (1 + 1 + 50) / 3
    const entry = hostEntry(soloRoom([100, 1, 1, 1, 1, 50, -1]));
    expect(entry.ao5).toBeCloseTo(52 / 3, 10);
  });

  it("marks an ao12 as a DNF when -1s age into the window", () => {
    // The two -1s enter the twelve-solve window late
    const solves = [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, -1, -1];
    expect(hostEntry(soloRoom(solves)).ao12).toBe(0);
  });
});

describe("rolling windows", () => {
  it("advance the ao5 as each new solve arrives", () => {
    const room = createRoom("Solo");
    expect(updateSettings(room.id, ENDLESS_SETTINGS)).toBe(true);
    startGame(room.id);

    const solve = (time: number) => {
      addResult(room.id, room.hostMemberId, time);
      incrementRound(room.id);
    };

    solve(12);
    solve(10);
    solve(14);
    solve(11);
    // Four solves: still one short of the window
    expect(hostEntry(room).ao5).toBeNull();

    solve(13);
    // [12, 10, 14, 11, 13]: drop 10 and 14 → (11 + 12 + 13) / 3 = 12
    expect(hostEntry(room).ao5).toBe(12);

    solve(20);
    // [10, 14, 11, 13, 20]: drop 10 and 20 → (11 + 13 + 14) / 3
    expect(hostEntry(room).ao5).toBeCloseTo(38 / 3, 10);

    solve(30);
    // [14, 11, 13, 20, 30]: drop 11 and 30 → (13 + 14 + 20) / 3
    expect(hostEntry(room).ao5).toBeCloseTo(47 / 3, 10);
  });
});

describe("mid-game joiners", () => {
  it("does not count pre-filled null rounds as solves", () => {
    // Joined during round 2: two null pre-fills, then four real solves
    // — four solves leave the ao5 pending
    const entry = hostEntry(soloRoomWithPreFills([null, null, 12, 13, 9, 14]));
    expect(entry.ao5).toBeNull();
  });

  it("fills the window from real solves only once enough exist", () => {
    // The five real solves [12, 13, 9, 14, 11] form the window, not
    // the pre-fills; drop 9 and 14 → (11 + 12 + 13) / 3 = 12
    const entry = hostEntry(
      soloRoomWithPreFills([null, null, 12, 13, 9, 14, 11]),
    );
    expect(entry.ao5).toBe(12);
  });
});

describe("Endless all-rounds average", () => {
  // The spec retains the trimmed average in both modes; an Endless
  // match has no final round, so the same trimmed mean runs over the
  // real solves so far
  it("trims the best and worst of the solves so far", () => {
    // [12, 10, 14, 11, 13]: drop 10 and 14 → (11 + 12 + 13) / 3 = 12
    const entry = hostEntry(soloRoom([12, 10, 14, 11, 13]));
    expect(entry.average).toBe(12);
  });

  it("stays pending until three real solves exist", () => {
    // Fewer than three real solves leave nothing once best and worst
    // are dropped
    expect(hostEntry(soloRoom([])).average).toBeNull();
    expect(hostEntry(soloRoom([12])).average).toBeNull();
    expect(hostEntry(soloRoom([12, 10])).average).toBeNull();
  });

  it("averages a minimal three-solve row on its middle solve", () => {
    // [12, 10, 14]: drop 10 and 14 → 12
    expect(hostEntry(soloRoom([12, 10, 14])).average).toBe(12);
  });

  it("excludes DNFs, real (-1) and legacy (0), before trimming", () => {
    // [12, -1, 10, 14, 11]: real solves [12, 10, 14, 11], drop 10
    // and 14 → (11 + 12) / 2 = 11.5
    expect(hostEntry(soloRoom([12, -1, 10, 14, 11])).average).toBe(11.5);
    expect(hostEntry(soloRoom([12, 0, 10, 14, 11])).average).toBe(11.5);
  });

  it("counts only real solves toward the three-solve threshold", () => {
    // One real solve plus two DNFs: not enough to trim
    expect(hostEntry(soloRoom([12, -1, 0])).average).toBeNull();
  });

  it("skips a mid-game joiner's pre-fill nulls", () => {
    // Pre-fills are not solves: the real [12, 10, 14] → 12
    const entry = hostEntry(soloRoomWithPreFills([null, null, 12, 10, 14]));
    expect(entry.average).toBe(12);
  });
});

describe("Endless rounds window in the snapshot", () => {
  // A solo Endless room at the between-round phase after `solves`:
  // the last round is complete but not yet advanced.
  function endlessRoomBetweenRounds(solves: number[]): Room {
    const room = createRoom("Solo");
    expect(updateSettings(room.id, ENDLESS_SETTINGS)).toBe(true);
    startGame(room.id);
    for (const [index, solve] of solves.entries()) {
      addResult(room.id, room.hostMemberId, solve);
      if (index < solves.length - 1) incrementRound(room.id);
    }
    return room;
  }

  it("ships only the last five solves after 30 Endless rounds", () => {
    // The between-round table's window is exactly five rounds, so the
    // broadcast snapshot stays a fixed size no matter how long the
    // match runs; the server keeps full results in memory (the ao100
    // needs 100 solves)
    const room = endlessRoomBetweenRounds(
      Array.from({ length: 30 }, (_, index) => 10 + index),
    );

    const snapshot = snapshotOf(room);
    expect(snapshot.round).toBe(29);
    expect(snapshot.phase).toBe("round_done");

    const entry = hostEntry(room);
    expect(entry.rounds).toHaveLength(5);
    // Rounds 25–29 (0-based) — the times recorded for them
    expect(entry.rounds).toEqual([35, 36, 37, 38, 39]);
  });

  it("grows the window one round at a time before round five", () => {
    // Three solves: the row covers rounds 0–2; later slots render empty
    const entry = hostEntry(endlessRoomBetweenRounds([10, 11, 12]));
    expect(entry.rounds).toEqual([10, 11, 12]);
  });

  it("keeps a mid-game joiner's pre-fill nulls inside the window", () => {
    // Joined during round 26: rounds 0–26 are pre-fill nulls, then
    // three real solves — the window shows the nulls then the solves
    const row = [...Array.from({ length: 27 }, () => null), 30, 31, 32];
    const entry = hostEntry(soloRoomWithPreFills(row));
    expect(entry.rounds).toEqual([null, null, 30, 31, 32]);
  });

  it("keeps shipping the full row in a 5-round match", () => {
    const room = createRoom("Solo");
    startGame(room.id);
    for (let round = 0; round < 5; round++) {
      addResult(room.id, room.hostMemberId, 10 + round);
      if (round < 4) incrementRound(room.id);
    }

    const entry = hostEntry(room);
    expect(entry.rounds).toEqual([10, 11, 12, 13, 14]);
  });
});
