import { describe, expect, it } from "vitest";
import type { RoomSettings } from "./types/index.ts";
import {
  acknowledgePlayAgain,
  addMember,
  addResult,
  addScramble,
  backToLobby,
  canStartNextRound,
  createRoom,
  getRoom,
  incrementRound,
  maybeResetToLobby,
  startGame,
  updateSettings,
} from "./rooms.js";
import { derivePhase, snapshotOf } from "./snapshot.js";

// Plain fixtures: every option the shared settings type allows
const FIVE_ROUND_SETTINGS: RoomSettings = {
  event: "3x3",
  rounds: 5,
  inspectionTime: 60,
};

const ENDLESS_SETTINGS: RoomSettings = {
  event: "3x3",
  rounds: "endless",
  inspectionTime: 60,
};

function createEndlessRoom() {
  const room = createRoom("Host");
  expect(updateSettings(room.id, ENDLESS_SETTINGS)).toBe(true);
  startGame(room.id);
  return room;
}

describe("endless round progression", () => {
  it("advances rounds past the 5-round mark without a gate", () => {
    const room = createEndlessRoom();

    // Rounds 1 through 12: well past where a 5-round match stops
    for (let expectedRound = 1; expectedRound <= 12; expectedRound++) {
      addResult(room.id, room.hostMemberId, 10);
      expect(canStartNextRound(room.id)).toBe(true);
      expect(incrementRound(room.id)).toBe(true);
      expect(getRoom(room.id)?.round).toBe(expectedRound);
    }
  });
});

describe("endless phase derivation", () => {
  it("cycles solving → round_done forever", () => {
    const room = createEndlessRoom();
    expect(derivePhase(room)).toBe("solving");

    // Round indexes 0 through 7: index 4 is where a 5-round match
    // would end; in Endless it is just another round
    for (let round = 0; round < 8; round++) {
      addResult(room.id, room.hostMemberId, 10);
      expect(derivePhase(room)).toBe("round_done");
      incrementRound(room.id);
      expect(derivePhase(room)).toBe("solving");
    }
  });

  it("never derives game_over at the would-be final round", () => {
    const room = createEndlessRoom();

    for (let round = 0; round < 4; round++) {
      addResult(room.id, room.hostMemberId, 10);
      incrementRound(room.id);
    }

    addResult(room.id, room.hostMemberId, 10);

    const snapshot = snapshotOf(room);
    expect(snapshot.phase).toBe("round_done");
    expect(snapshot.round).toBe(4);
    expect(snapshot.settings.rounds).toBe("endless");
  });
});

describe("settings validation", () => {
  it("defaults to a 5-round match", () => {
    const room = createRoom("Host");
    expect(room.settings.rounds).toBe(5);
  });

  it("accepts both round options before the game starts", () => {
    const fiveRound = createRoom("Host");
    expect(updateSettings(fiveRound.id, FIVE_ROUND_SETTINGS)).toBe(true);
    expect(getRoom(fiveRound.id)?.settings.rounds).toBe(5);

    const endless = createRoom("Host");
    expect(updateSettings(endless.id, ENDLESS_SETTINGS)).toBe(true);
    expect(getRoom(endless.id)?.settings.rounds).toBe("endless");
  });

  it("still rejects settings changes once the game has started", () => {
    const room = createRoom("Host");
    startGame(room.id);
    expect(updateSettings(room.id, ENDLESS_SETTINGS)).toBe(false);
  });
});

describe("back to lobby (Endless host reset)", () => {
  function createEndlessRoomBetweenRounds() {
    const room = createRoom("Host");
    const player = addMember(room.id, "Player")!;
    expect(updateSettings(room.id, ENDLESS_SETTINGS)).toBe(true);
    startGame(room.id);

    // Two rounds in: times on the board, scrambles recorded, and a
    // stray play-again ack — everything a reset must wipe
    addResult(room.id, room.hostMemberId, 11);
    addResult(room.id, player.id, 21);
    incrementRound(room.id);
    addResult(room.id, room.hostMemberId, 10);
    addResult(room.id, player.id, 20);
    room.scrambles = ["s1", "s2"];
    expect(acknowledgePlayAgain(room.id, room.hostMemberId)).toBe(true);

    return { room, player };
  }

  it("refuses mid-solve and leaves the room untouched", () => {
    const room = createEndlessRoom();
    expect(derivePhase(room)).toBe("solving");
    room.scrambles = ["s1"];

    expect(backToLobby(room)).toBe(false);

    expect(room.round).toBe(0);
    expect(room.scrambles).toEqual(["s1"]);
    expect(snapshotOf(room).phase).toBe("solving");
  });

  it("refuses while already in the lobby", () => {
    const room = createRoom("Host");
    expect(derivePhase(room)).toBe("lobby");

    expect(backToLobby(room)).toBe(false);

    expect(room.round).toBe(-1);
    expect(snapshotOf(room).phase).toBe("lobby");
  });

  it("refuses between rounds of a 5-round match", () => {
    const room = createRoom("Host");
    startGame(room.id);
    addResult(room.id, room.hostMemberId, 10);
    expect(derivePhase(room)).toBe("round_done");

    expect(backToLobby(room)).toBe(false);

    expect(room.round).toBe(0);
    expect(snapshotOf(room).phase).toBe("round_done");
  });

  it("refuses at a 5-round game over — play again remains the only reset", () => {
    const room = createRoom("Host");
    startGame(room.id);
    for (let round = 0; round < 5; round++) {
      addResult(room.id, room.hostMemberId, 10);
      if (round < 4) incrementRound(room.id);
    }
    expect(derivePhase(room)).toBe("game_over");

    expect(backToLobby(room)).toBe(false);

    expect(room.round).toBe(4);
    expect(snapshotOf(room).phase).toBe("game_over");
  });

  it("leaves the 5-round play-again flow as the only reset path", () => {
    const room = createRoom("Alice");
    const bob = addMember(room.id, "Bob")!;
    startGame(room.id);
    for (let round = 0; round < 5; round++) {
      addResult(room.id, room.hostMemberId, 10);
      addResult(room.id, bob.id, 12);
      if (round < 4) incrementRound(room.id);
    }
    expect(derivePhase(room)).toBe("game_over");

    // Back to Lobby never applies here; only play-again acks reset
    expect(backToLobby(room)).toBe(false);

    expect(maybeResetToLobby(room)).toBe(false);
    acknowledgePlayAgain(room.id, room.hostMemberId);
    expect(maybeResetToLobby(room)).toBe(false);
    acknowledgePlayAgain(room.id, bob.id);
    expect(maybeResetToLobby(room)).toBe(true);
    expect(snapshotOf(room).phase).toBe("lobby");
  });

  it("resets an Endless between-round room to a clean lobby", () => {
    const { room } = createEndlessRoomBetweenRounds();
    expect(derivePhase(room)).toBe("round_done");

    expect(backToLobby(room)).toBe(true);

    expect(room.round).toBe(-1);
    expect(room.results.size).toBe(0);
    expect(room.scrambles).toEqual([]);
    expect(room.playAgainMemberIds.size).toBe(0);
    // A room reset, not a match end: no final leaderboard captured
    expect(room.finalLeaderboard).toBeNull();

    const snapshot = snapshotOf(room);
    expect(snapshot.phase).toBe("lobby");
    expect(snapshot.round).toBe(-1);
    expect(snapshot.scrambles).toEqual([]);
    expect(snapshot.playAgainMemberIds).toEqual([]);
    expect(snapshot.leaderboard).toEqual([
      {
        rank: 1,
        name: "Host",
        rounds: [],
        average: null,
        best: null,
        ao5: null,
        ao12: null,
        ao100: null,
      },
      {
        rank: 2,
        name: "Player",
        rounds: [],
        average: null,
        best: null,
        ao5: null,
        ao12: null,
        ao100: null,
      },
    ]);
    // Settings survive so the host can change them back in the lobby
    expect(updateSettings(room.id, FIVE_ROUND_SETTINGS)).toBe(true);
  });
});

describe("scramble history cap", () => {
  it("keeps at most the 20 newest scrambles over a long Endless match", () => {
    const room = createEndlessRoom();

    // 30 scrambles: well past the cap, as an hours-long session would be
    for (let round = 0; round < 30; round++) {
      addScramble(room.id, `scramble-${round}`);

      const scrambles = getRoom(room.id)!.scrambles;
      expect(scrambles.length).toBeLessThanOrEqual(20);
    }

    // The window slid: the ten oldest dropped, the newest kept in order,
    // and the broadcast snapshot stays that fixed size
    const snapshot = snapshotOf(room);
    expect(snapshot.scrambles).toHaveLength(20);
    expect(snapshot.scrambles[0]).toBe("scramble-10");
    expect(snapshot.scrambles.at(-1)).toBe("scramble-29");
  });

  it("keeps the full 5-round scramble history intact", () => {
    const room = createRoom("Host");
    startGame(room.id);

    for (let round = 0; round < 5; round++)
      addScramble(room.id, `scramble-${round}`);

    // The results screen shows every round's scramble, so all 5 must stay
    expect(snapshotOf(room).scrambles).toEqual([
      "scramble-0",
      "scramble-1",
      "scramble-2",
      "scramble-3",
      "scramble-4",
    ]);
  });
});

describe("5-round mode (regression)", () => {
  it("stops after the fifth round and ends on game_over", () => {
    const room = createRoom("Host");
    startGame(room.id);

    for (let round = 0; round < 5; round++) {
      expect(canStartNextRound(room.id)).toBe(round < 4);
      addResult(room.id, room.hostMemberId, 10);
      expect(derivePhase(room)).toBe(round < 4 ? "round_done" : "game_over");
      expect(incrementRound(room.id)).toBe(round < 4);
    }

    expect(canStartNextRound(room.id)).toBe(false);
    expect(incrementRound(room.id)).toBe(false);
    expect(derivePhase(room)).toBe("game_over");
  });

  it("derives the same final leaderboard as before", () => {
    const room = createRoom("Alice");
    const bob = addMember(room.id, "Bob")!;
    startGame(room.id);

    // [Alice's solve, Bob's solve] per round; Bob's opening 0 is a DNF
    const solvesByRound: [number, number][] = [
      [12, 0],
      [10, 20],
      [14, 18],
      [11, 22],
      [13, 16],
    ];

    for (const [roundIndex, [aliceTime, bobTime]] of solvesByRound.entries()) {
      addResult(room.id, room.hostMemberId, aliceTime);
      addResult(room.id, bob.id, bobTime);
      if (roundIndex < solvesByRound.length - 1) {
        expect(incrementRound(room.id)).toBe(true);
      }
    }

    // Hand-computed: Alice's trimmed average drops her best 10 and
    // worst 14; Bob's DNF shows as null and his average drops 16 and 22.
    // The ao5 windows: Alice's [12, 10, 14, 11, 13] drops 10 and 14;
    // Bob's [0, 20, 18, 22, 16] drops the DNF and his best 16
    const snapshot = snapshotOf(room);
    expect(snapshot.phase).toBe("game_over");
    expect(snapshot.leaderboard).toEqual([
      {
        rank: 1,
        name: "Alice",
        rounds: [12, 10, 14, 11, 13],
        average: 12,
        best: 10,
        ao5: 12,
        ao12: null,
        ao100: null,
      },
      {
        rank: 2,
        name: "Bob",
        rounds: [null, 20, 18, 22, 16],
        average: 20,
        best: 16,
        ao5: 20,
        ao12: null,
        ao100: null,
      },
    ]);
  });
});


