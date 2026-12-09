import type { LeaderboardEntry, RoomSettings } from "@cubeclash/types";
export type { RoomSettings };

export interface Member {
  id: string;
  nickname: string;
}

export interface Room {
  id: string;
  hostMemberId: string;
  members: Member[];
  round: number;
  // Null entries are mid-game-join pre-fill rounds, not solves (design D5)
  results: Map<string, (number | null)[]>;
  scrambles: string[];
  settings: RoomSettings;
  playAgainMemberIds: Set<string>;
  finalLeaderboard: LeaderboardEntry[] | null;
}
