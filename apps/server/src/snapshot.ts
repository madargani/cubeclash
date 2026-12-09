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
import type { Room } from "./types/index.ts";

type CubeClashServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

export function calculateLeaderboard(room: Room): LeaderboardEntry[] {
  const entries: LeaderboardEntry[] = [];
  const isEndless = room.settings.rounds === "endless";

  for (const member of room.members) {
    const times = room.results.get(member.id) || [];
    const rounds: (number | null)[] = [];

    // Fill rounds with times or null; an Endless match has no fixed
    // round count, so the board covers the rounds played so far
    const roundsShown =
      room.settings.rounds === "endless"
        ? room.round + 1
        : room.settings.rounds;
    for (let i = 0; i < roundsShown; i++) {
      rounds.push(times[i] || null);
    }

    // Calculate average if all rounds done — a fixed-round match only:
    // an Endless match has no final round to complete (design D2,
    // Endless exception)
    let average = null;
    if (!isEndless && times.length == room.settings.rounds) {
      const validTimes = times.filter((x) => x > 0);
      if (validTimes.length >= room.settings.rounds - 1) {
        // Remove best and worst time
        validTimes.sort();
        if (validTimes.length == room.settings.rounds) validTimes.pop();
        validTimes.shift();

        average = validTimes.reduce((sum, x) => sum + x) / validTimes.length;
      }
    }

    // Calculate best time
    const validTimes = times.filter((x) => x > 0);
    const best = validTimes.length > 0 ? Math.min(...validTimes) : null;

    entries.push({
      rank: 0, // Will be calculated after sorting
      name: member.nickname,
      rounds,
      average,
      best,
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
  const isFinalRound =
    room.settings.rounds !== "endless" &&
    room.round === room.settings.rounds - 1;
  return isFinalRound ? "game_over" : "round_done";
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
