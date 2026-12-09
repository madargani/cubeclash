import { randomUUID } from "node:crypto";
import type { Member, Room, RoomSettings } from "./types/index.ts";
import {
  DEFAULT_ROOM_SETTINGS,
  isEndlessMatch,
  isFixedRoundMatch,
  ROUND_OPTIONS,
} from "@cubeclash/types";
import { derivePhase } from "./snapshot.js";

const rooms = new Map<string, Room>();

function generateRoomId(): string {
  const ID_LENGTH = 8;
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  let id = "";
  for (let i = 0; i < ID_LENGTH; i++)
    id += chars[Math.floor(Math.random() * chars.length)];

  return id;
}

export function createRoom(hostNickname: string): Room {
  let id: string;
  do {
    id = generateRoomId();
  } while (rooms.has(id));

  const host: Member = {
    id: randomUUID(),
    nickname: hostNickname,
  };

  const room: Room = {
    id,
    hostMemberId: host.id,
    members: [host],
    round: -1,
    results: new Map(),
    scrambles: [],
    settings: { ...DEFAULT_ROOM_SETTINGS } as RoomSettings,
    playAgainMemberIds: new Set(),
    finalLeaderboard: null,
  };

  rooms.set(id, room);

  return room;
}

export function deleteRoom(roomId: string): void {
  rooms.delete(roomId);
}

export function getRoom(roomId: string): Room | undefined {
  return rooms.get(roomId);
}

export function roomExists(roomId: string): boolean {
  return rooms.has(roomId);
}

export function addMember(
  roomId: string,
  nickname: string,
): Member | undefined {
  const room = rooms.get(roomId);
  if (!room) return undefined;

  const member: Member = {
    id: randomUUID(),
    nickname,
  };

  room.members.push(member);

  return member;
}

export function getMember(roomId: string, memberId: string): Member | undefined {
  const room = rooms.get(roomId);
  if (!room) return undefined;

  return room.members.find((m) => m.id === memberId);
}

export function countMembers(roomId: string): number {
  const room = rooms.get(roomId);
  if (!room) return 0;

  return room.members.length;
}

export function startGame(roomId: string): void {
  const room = rooms.get(roomId);
  if (!room) return;

  for (const member of room.members) room.results.set(member.id, []);
  room.round = 0;
  room.scrambles = [];
  room.playAgainMemberIds.clear();
}

// The full history ships in every broadcast snapshot, so it is capped to
// the newest few: the 5-round results screen needs at most 5, the rolling
// times window reads results, and an Endless match otherwise grows the
// payload on every solve forever
const SCRAMBLE_HISTORY_CAP = 20;

export function addScramble(roomId: string, scramble: string): void {
  const room = rooms.get(roomId);
  if (!room) return;

  room.scrambles.push(scramble);
  if (room.scrambles.length > SCRAMBLE_HISTORY_CAP)
    room.scrambles.splice(0, room.scrambles.length - SCRAMBLE_HISTORY_CAP);
}

export function addResult(
  roomId: string,
  memberId: string,
  time: number,
): void {
  const room = rooms.get(roomId);
  if (!room) return;

  const memberRecords = room.results.get(memberId);
  if (memberRecords === undefined) return;

  // if result already sent
  if (memberRecords.length > room.round) return;

  memberRecords.push(time);
}

export function areAllDone(roomId: string): boolean {
  const room = rooms.get(roomId);
  if (!room) return false;

  // Every remaining member counts toward round completion (design D2)
  for (const member of room.members) {
    const memberRecords = room.results.get(member.id);
    if (memberRecords === undefined) return false;
    if (memberRecords.length <= room.round) return false;
  }

  return true;
}

export function getCurrentRound(roomId: string): number {
  const room = rooms.get(roomId);
  if (!room) return -1;
  return room.round;
}

export function canStartNextRound(roomId: string): boolean {
  const room = rooms.get(roomId);
  if (!room) return false;

  // A fixed-round match stops at its final round; the gate never
  // applies to an Endless match (design D2, Endless exception)
  if (isFixedRoundMatch(room.settings)) {
    return room.round < room.settings.rounds - 1;
  }
  return true;
}

export function incrementRound(roomId: string): boolean {
  const room = rooms.get(roomId);
  if (!room) return false;

  if (isFixedRoundMatch(room.settings)) {
    if (room.round >= room.settings.rounds - 1) return false;
    room.round += 1;
    return true;
  }

  // Rounds advance without limit in an Endless match (design D2,
  // Endless exception)
  room.round += 1;
  return true;
}

export function updateSettings(roomId: string, settings: RoomSettings): boolean {
  const room = rooms.get(roomId);
  if (!room) return false;

  // Don't allow settings changes when game is in progress
  if (room.round >= 0) return false;

  // Validate settings values: the round count must be a listed option
  if (!ROUND_OPTIONS.includes(settings.rounds)) return false;
  if (settings.inspectionTime < 0) return false;

  room.settings = settings;
  return true;
}

export function acknowledgePlayAgain(
  roomId: string,
  memberId: string,
): boolean {
  const room = rooms.get(roomId);
  if (!room) return false;

  if (room.playAgainMemberIds.has(memberId)) return false;

  room.playAgainMemberIds.add(memberId);
  return true;
}

export function removeMember(roomId: string, memberId: string): boolean {
  const room = rooms.get(roomId);
  if (!room) return false;

  const index = room.members.findIndex((member) => member.id === memberId);
  if (index === -1) return false;

  room.members.splice(index, 1);
  room.results.delete(memberId);
  return true;
}

export function resetToLobby(room: Room): void {
  room.round = -1;
  room.scrambles = [];
  room.results.clear();
  room.playAgainMemberIds.clear();
}

export function backToLobby(room: Room): boolean {
  // A host-initiated soft reset of an Endless match, valid only in the
  // between-round phase — never mid-solve, never in a fixed-round match
  // (design D2, Endless exception)
  if (!isEndlessMatch(room.settings)) return false;
  if (derivePhase(room) !== "round_done") return false;

  resetToLobby(room);
  return true;
}

export function maybeResetToLobby(room: Room): boolean {
  // Only a game-over room can reset, and only once every member
  // has acknowledged Play Again (design D2)
  if (derivePhase(room) !== "game_over") return false;

  const allAcknowledged = room.members.every((member) =>
    room.playAgainMemberIds.has(member.id),
  );

  if (!allAcknowledged) return false;

  resetToLobby(room);
  return true;
}
