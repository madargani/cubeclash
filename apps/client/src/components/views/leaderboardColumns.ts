import type { RoundOption } from "@cubeclash/types";
import { ROLLING_WINDOW_SIZE } from "@cubeclash/types";
import { formatTime } from "../../lib/utils";

// The rounds (0-based indices into a leaderboard entry's `rounds` row)
// shown in the rolling times window, anchored at the round just
// completed. Before the match reaches its fifth round the window
// starts at round 0 and the not-yet-played slots render empty,
// matching the fixed-round layout; afterwards it rolls with the last
// five completed rounds.
export function rollingWindowRounds(currentRound: number): number[] {
  const start = Math.max(0, currentRound - (ROLLING_WINDOW_SIZE - 1));
  return Array.from({ length: ROLLING_WINDOW_SIZE }, (_, i) => start + i);
}

// The times a leaderboard entry shows in the rolling window. An
// Endless snapshot ships a truncated `rounds` row covering exactly
// the window, so values are read relative to the window's first
// round; a fixed-round row is indexed by round number, which is the
// same thing since its window always starts at round 0.
export function rollingWindowValues(
  rounds: (number | null)[],
  currentRound: number,
): (number | null)[] {
  const windowRounds = rollingWindowRounds(currentRound);
  const firstRound = windowRounds[0];
  return windowRounds.map((round) => rounds[round - firstRound] ?? null);
}

// A leaderboard ao column value: null means the player does not have
// enough solves yet; 0 is a DNF ao (two or more DNF solves in the
// window), matching the time-0-is-DNF convention in shared types.
export function formatAo(ao: number | null): string {
  if (ao === null) return "–";
  if (ao === 0) return "DNF";
  return formatTime(ao);
}

// The host's round-advance control on the between-round screen. An
// Endless match has no final round, so the button never relabels and
// never disappears; a fixed-round match keeps the classic flow, with
// the second-to-last round labelled Final Round and no button after
// the last round.
export function nextRoundButton(
  rounds: RoundOption,
  currentRound: number,
): { visible: boolean; label: string } {
  if (rounds === "endless") return { visible: true, label: "Next Round" };

  return {
    visible: currentRound < rounds - 1,
    label: currentRound === rounds - 2 ? "Final Round" : "Next Round",
  };
}
