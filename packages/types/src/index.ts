// Uniform ack contract for the ack-based room requests (create_room,
// join_room): success carries only memberId, failure carries a
// stable machine-readable code plus a human-readable message.
export type AckErrorCode =
  | "room_not_found"
  | "nickname_taken"
  | "already_in_room"
  | "timeout"
  | "not_host"
  | "wrong_phase";

export type RoomAck =
  | { memberId: string }
  | { error: string; code: AckErrorCode };

// Leaderboard Types
export interface LeaderboardEntry {
  rank: number;
  name: string;
  rounds: (number | null)[];
  average: number | null;
  best: number | null;
  // Latest rolling averages over the player's most recent solves.
  // null = not enough solves yet; 0 = DNF (two or more DNF solves in
  // the window), matching the non-positive-time-is-DNF convention.
  ao5: number | null;
  ao12: number | null;
  ao100: number | null;
}

// Room Snapshot Types
export type RoomPhase = "lobby" | "solving" | "round_done" | "game_over";

export interface RoomMemberView {
  id: string;
  nickname: string;
}

export interface RoomSnapshot {
  roomId: string;
  hostMemberId: string;
  phase: RoomPhase;
  round: number;
  settings: RoomSettings;
  scrambles: string[];
  members: RoomMemberView[];
  playAgainMemberIds: string[];
  leaderboard: LeaderboardEntry[];
}

// Socket.io Types
export interface ServerToClientEvents {
  room_state: (snapshot: RoomSnapshot) => void;
}

export interface ClientToServerEvents {
  create_room: (
    nickname: string,
    callback: (ack: RoomAck) => void,
  ) => void;
  join_room: (
    nickname: string,
    roomId: string,
    callback: (ack: RoomAck) => void,
  ) => void;
  start_game: () => void;
  next_round: () => void;
  submit_solve: (time: number) => void;
  update_settings: (settings: RoomSettings) => void;
  play_again: () => void;
  back_to_lobby: (callback: (ack: RoomAck) => void) => void;
  leave_room: () => void;
}

export interface InterServerEvents {}

export interface SocketData {
  roomId?: string;
  memberId?: string;
}

// Room Settings

// Runtime constants - use these in UI to render options
export const ROOM_EVENT_OPTIONS = ["3x3", "4x4"] as const;
export const ROUND_OPTIONS = [5, "endless"] as const;
export const DEFAULT_INSPECTION_TIME = 60;

// The between-round times table shows a rolling window of this many
// recent rounds in both modes; an Endless snapshot ships exactly this
// many rounds per player, so broadcasts stay a fixed size over an
// unbounded match.
export const ROLLING_WINDOW_SIZE = 5;

// Types derived from constants - these update automatically when you add options
export type RoomEvent = (typeof ROOM_EVENT_OPTIONS)[number];
export type RoundOption = (typeof ROUND_OPTIONS)[number];
export type InspectionTime = number;

// Default settings - use in both server and client
export const DEFAULT_ROOM_SETTINGS = {
  event: ROOM_EVENT_OPTIONS[0],
  rounds: ROUND_OPTIONS[0],
  inspectionTime: DEFAULT_INSPECTION_TIME,
} as const;

// Room Settings interface - uses derived types
export interface RoomSettings {
  event: RoomEvent;
  rounds: RoundOption;
  inspectionTime: InspectionTime;
}

// An Endless match has no fixed round count: rounds advance until the
// players leave (spec #2). The single source of truth for the mode —
// server and client branch on this, never on the raw option string.
export function isEndlessMatch(settings: RoomSettings): boolean {
  return settings.rounds === "endless";
}

// The complement, typed as a predicate: narrowing to a fixed-round
// match also pins `rounds` to its numeric option, so round-count
// gates can read the count without re-testing the mode.
export function isFixedRoundMatch(
  settings: RoomSettings,
): settings is RoomSettings & { rounds: Exclude<RoundOption, "endless"> } {
  return settings.rounds !== "endless";
}
