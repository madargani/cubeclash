import type { RoundOption } from "@cubeclash/types";

// The rounds `<Select>` trades in strings, but the shared setting is the
// `RoundOption` union; these two keep the mapping honest so picking
// Endless in the lobby persists as `"endless"`, not NaN.
export function roundOptionLabel(option: RoundOption): string {
  return option === "endless" ? "Endless" : String(option);
}

export function parseRoundOption(value: string): RoundOption {
  return value === "endless"
    ? "endless"
    : (Number(value) as Extract<RoundOption, number>);
}
