import type { RoomSettings } from "./types/index.ts";

// Shared test fixtures (spec #2): the plain settings objects for every
// round option the shared type allows, so suites stop copy-defining
// them.
export const FIVE_ROUND_SETTINGS: RoomSettings = {
  event: "3x3",
  rounds: 5,
  inspectionTime: 60,
};

export const ENDLESS_SETTINGS: RoomSettings = {
  event: "3x3",
  rounds: "endless",
  inspectionTime: 60,
};
