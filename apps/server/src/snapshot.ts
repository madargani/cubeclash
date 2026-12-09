import type { Server } from "socket.io";
import type {
  ClientToServerEvents,
  InterServerEvents,
  LeaderboardEntry,
  RoomMemberView,
  RoomPhase,
  RoomSnapshot,
  ServerToClientEvents,
  SocketData,
} from "@cubeclash/types";
import {
  isEndlessMatch,
  isFixedRoundMatch,
  ROLLING_WINDOW_SIZE,
} from "@cubeclash/types";
import type { Room } from "./types/index.ts";

type CubeClashServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

// The leaderboard's rolling-average columns (spec #2), per standard
// speedcubing ao definitions: the window of recent solves each
// averages over, and how many best/worst solves the trim drops.
const AO_SPECS = {
  ao5: { windowSize: 5, trimCount: 1 },
  ao12: { windowSize: 12, trimCount: 1 },
  ao100: { windowSize: 100, trimCount: 5 },
} as const;

interface AoSpec {
  windowSize: number;
  trimCount: number;
}

// Standard speedcubing rolling average: the player's `windowSize`
// most recent solves, dropping the `trimCount` best and worst. Any
// non-positive time is a DNF (existing convention): 0 from the
// legacy convention, and -1 — the value useStackmat submits when
// inspection runs out, since it never sets a time on a timeout. A DNF
// ranks as the worst solve in the window, and two or more DNFs make
// the average itself a DNF, represented as 0. Fewer than `windowSize`
// solves leaves the average pending (null). Mid-game joiners'
// pre-filled null rounds are not solves and never enter the window.
function calculateAo(times: (number | null)[], spec: AoSpec): number | null {
  const solves = times.filter((time): time is number => time !== null);
  if (solves.length < spec.windowSize) return null;

  const window = solves.slice(-spec.windowSize);
  const isDnf = (time: number): boolean => time <= 0;
  if (window.filter(isDnf).length >= 2) return 0;

  // Rank DNFs behind every real time so trims drop them first
  const ranked = window
    .map((time) => (isDnf(time) ? Number.POSITIVE_INFINITY : time))
    .sort((a, b) => a - b);
  const trimmed = ranked.slice(
    spec.trimCount,
    ranked.length - spec.trimCount,
  );

  return trimmed.reduce((sum, time) => sum + time, 0) / trimmed.length;
}

export function calculateLeaderboard(room: Room): LeaderboardEntry[] {
  const entries: LeaderboardEntry[] = [];
  const isEndless = isEndlessMatch(room.settings);

  for (const member of room.members) {
    const times = room.results.get(member.id) || [];
    const rounds: (number | null)[] = [];

    // Fill rounds with times or null. A fixed-round match ships the
    // full row; an Endless match ships only the rolling window the
    // between-round table shows, anchored at the round just completed,
    // so the broadcast stays a fixed size — the in-memory results stay
    // complete (the ao100 needs 100 solves).
    if (isFixedRoundMatch(room.settings)) {
      for (let i = 0; i < room.settings.rounds; i++) {
        rounds.push(times[i] || null);
      }
    } else {
      const windowStart = Math.max(0, room.round - (ROLLING_WINDOW_SIZE - 1));
      for (let i = windowStart; i <= room.round; i++) {
        rounds.push(times[i] || null);
      }
    }

    // Calculate the all-rounds trimmed average. A fixed-round match
    // averages once every round is done; an Endless match has no
    // final round to complete, so the same trimmed mean runs over the
    // real solves so far, pending until three exist to leave something
    // after the trim (design D2, Endless exception)
    let average = null;
    if (isEndless) {
      const realSolves = times.filter((x): x is number => x !== null && x > 0);
      if (realSolves.length >= 3) {
        // Remove best and worst time
        const trimmed = [...realSolves].sort((a, b) => a - b);
        trimmed.pop();
        trimmed.shift();
        average = trimmed.reduce((sum, x) => sum + x, 0) / trimmed.length;
      }
    } else if (times.length == room.settings.rounds) {
      const validTimes = times.filter((x): x is number => x !== null && x > 0);
      if (validTimes.length >= room.settings.rounds - 1) {
        // Remove best and worst time
        validTimes.sort();
        if (validTimes.length == room.settings.rounds) validTimes.pop();
        validTimes.shift();

        average = validTimes.reduce((sum, x) => sum + x) / validTimes.length;
      }
    }

    // Calculate best time
    const validTimes = times.filter((x): x is number => x !== null && x > 0);
    const best = validTimes.length > 0 ? Math.min(...validTimes) : null;

    entries.push({
      rank: 0, // Will be calculated after sorting
      name: member.nickname,
      rounds,
      average,
      best,
      ao5: calculateAo(times, AO_SPECS.ao5),
      ao12: calculateAo(times, AO_SPECS.ao12),
      ao100: calculateAo(times, AO_SPECS.ao100),
    });
  }

  // Sort by average (null averages go to bottom)
  entries.sort((a, b) => {
    if (a.average === null && b.average === null) return 0;
    if (a.average === null) return 1;
    if (b.average === null) return -1;
    return a.average - b.average;
  });

  // Assign ranks
  entries.forEach((entry, index) => {
    entry.rank = index + 1;
  });

  return entries;
}

export function derivePhase(room: Room): RoomPhase {
  if (room.round < 0) return "lobby";

  // Solving while any member's results row is short for the current
  // round (design D2)
  const allDone = room.members.every((member) => {
    const times = room.results.get(member.id);
    return times !== undefined && times.length > room.round;
  });

  if (!allDone) return "solving";

  // A fixed-round match ends on its final round; an Endless match has
  // no final round, so the between-round phase repeats forever
  // (design D2, Endless exception)
  if (isFixedRoundMatch(room.settings)) {
    return room.round === room.settings.rounds - 1
      ? "game_over"
      : "round_done";
  }
  return "round_done";
}

export function deriveHostMemberId(room: Room): string {
  // The room's host member, else the first member in join order (design D2)
  const host = room.members.find((member) => member.id === room.hostMemberId);
  return host?.id ?? room.members[0]?.id ?? "";
}

export function snapshotOf(room: Room): RoomSnapshot {
  const members: RoomMemberView[] = room.members.map((member) => ({
    id: member.id,
    nickname: member.nickname,
  }));

  return {
    roomId: room.id,
    hostMemberId: deriveHostMemberId(room),
    phase: derivePhase(room),
    round: room.round,
    settings: room.settings,
    scrambles: room.scrambles,
    members,
    playAgainMemberIds: [...room.playAgainMemberIds],
    leaderboard: room.finalLeaderboard ?? calculateLeaderboard(room),
  };
}

function syncFinalLeaderboard(room: Room): void {
  // Capture the final board on game-over entry, clear it on any phase exit
  // (design D3)
  if (derivePhase(room) === "game_over") {
    if (room.finalLeaderboard === null) {
      room.finalLeaderboard = calculateLeaderboard(room);
    }
  } else {
    room.finalLeaderboard = null;
  }
}

export function broadcastRoomState(io: CubeClashServer, room: Room): void {
  syncFinalLeaderboard(room);
  io.to(room.id).emit("room_state", snapshotOf(room));
}
