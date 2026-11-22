# Proposal

## Why

When a game ends the room is stuck: the results page offers only "Leave Room", which is a purely client-side exit (the server never learns about it, so the leaver still looks connected, their nickname stays reserved, and the host role never passes on), and the room can never be reused for another game — the previous change (design D7) explicitly replaced a broken client-only "Play Again" with "Leave Room" and deferred a true server-side play-again. This change delivers that follow-up: the same room becomes playable again without everyone re-creating it, and leaving actually leaves.

## What Changes

- New `play_again` action any member can take from the results page — not host-gated. Acknowledgment is per-member: each member stays on the results page until they themselves click Play Again, then their own view returns to the lobby. One member clicking does not move anyone else.
- The room remains in the game-over state until every connected member has acknowledged Play Again (disconnected members don't block, as with round completion). When the last one acknowledges, the room resets to the lobby: round, scrambles, results, and acknowledgments are cleared; settings and the member list are preserved. A new game cannot be started while the room is still in the game-over state.
- The results leaderboard is frozen at the moment the game ends and stays static while members linger on the results page: a member who leaves no longer appears in the member list but their results row remains on everyone's results view, and members joining during this window do not appear on it.
- New `leave_room` action making "Leave Room" a real server-side leave: the member is removed from the room entirely (nickname freed for new joiners, socket binding released so the same tab can join another room without a reload), their results row leaves the live leaderboard, and the room is deleted when the last member leaves.
- When the host leaves via Leave Room, the host role passes permanently to the earliest-joined connected member (a removed member can never rejoin, so the existing effective-host rule lands on the new host for good). Tab-close disconnects keep today's temporary host pass-and-return behavior.
- The room snapshot gains a `playAgainMemberIds` list, and a client's view during game over is derived from the snapshot phase plus whether the client's own member id appears in that list (lobby if acknowledged, results if not). Payloads stay identical for all members.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `game-rounds`: adds the post-game flow — per-member Play Again acknowledgment, the room staying in game over until every connected member has acknowledged, the reset to lobby (what is cleared vs. preserved), and the block on starting a new game during that window.
- `room-membership`: adds explicit leave — member removed entirely (nickname freed, binding released), permanent host reassignment when the host leaves, room deletion when the last member leaves; the room-bound message list gains the two new actions.
- `room-sync`: the broadcast-on-every-mutation list gains Play Again acknowledgment and leave; snapshot contents gain `playAgainMemberIds` and the frozen final leaderboard while the game is over; client view derivation during game over becomes phase plus the member's own acknowledgment status.

## Impact

- `packages/types/src/index.ts`: `RoomSnapshot` gains `playAgainMemberIds: string[]`; `ClientToServerEvents` gains `play_again(): void` and `leave_room(): void`. Additive — no existing signature changes.
- `apps/server/src`: `rooms.ts` gains member removal (with host reassignment), play-again acknowledgment, and reset-to-lobby functions; `types/index.ts` `Room` gains the acknowledgment list and frozen leaderboard fields; `snapshot.ts` captures/uses the frozen leaderboard and includes the acknowledgment list; `handlers/` gain `play_again` and `leave_room` handlers plus a reset check on disconnect and leave.
- `apps/client/src`: `useSocketActions` gains the two actions; `RoomContainer` switches the game-over view on the member's own acknowledgment; `Results` adds the Play Again button next to Leave Room and emits `leave_room` before local cleanup; `Lobby` renders a waiting state (Start and settings editing disabled) while the room is still in game over.
- No dependency changes. Protocol is additive: old clients ignore the new snapshot field and never emit the new events, so a coordinated single deploy of the monorepo has no migration concerns.
- Out of scope: leaving from views other than the results page (tab-close disconnect semantics remain), spectator roles, per-room game history.
