# Design

## Context

Today the game-over phase is a dead end: `Results.tsx` offers a client-only "Leave Room" (`clearRoomSession` + `resetRoom` + navigate home — the server never learns, the leaver's binding and nickname stay live), and no path returns a room to the lobby (the previous change's design D7 deliberately replaced a broken client-only Play Again with this button and deferred a real one). Phase is derived (`round < 0` → lobby; final round all-done → `game_over`); every mutation funnels through `broadcastRoomState(io, room)` → `snapshotOf(room)`; host is derived (`deriveHostMemberId`); round completion counts connected members only; mid-round joiners get a `round + 1`-nulls results row so they count as done for the current round. See proposal.md for motivation, and the three delta specs for the required behavior.

Constraint carried from the user's decisions: Play Again is per-member (any member; everyone stays on the results page until *they* click it), and Leave Room removes the member entirely while the ended game's results view stays frozen for remaining viewers.

## Goals / Non-Goals

**Goals:**

- Reuse the room for another game with zero re-creation, via per-member acknowledgment and a derived reset point.
- Keep every existing derivation (phase, host, leaderboard, round completion) intact; add state only where observable behavior demands it.
- Make leaving a real server-side event consistent with the existing mutation → broadcast funnel.
- Keep snapshots identical for all members (the ack list is room data, not per-recipient data).

**Non-Goals:**

- Leaving from views other than the results page (tab-close disconnect semantics remain unchanged).
- Persisting finished-game results beyond the game-over window (reset discards them; no history feature).
- Auto-returning new joiners to the lobby during the window (they follow the uniform results-until-ack rule).
- Changing start/rejoin/create/join semantics in any other way.

## Decisions

### D1: Per-member acknowledgment on the Room, mirrored in the snapshot

`Room` gains `playAgainMemberIds: Set<string>`. A `play_again` event from a bound member adds their id (idempotent — a duplicate is a no-op with no broadcast). Not host-gated, per the user's decision. The snapshot serializes it as `playAgainMemberIds: string[]`, so payloads stay identical for every member; each client consults only its own id. Alternative rejected: per-recipient `phase` values in snapshots — that would break the "no per-recipient data" rule in room-sync.

The handler ignores `play_again` when the phase is not `game_over`, and `startGame` clears the set alongside its other fresh-game initialization. Together these prevent stale acknowledgments from leaking into a later game's window (e.g., a stray `play_again` in the lobby would otherwise pre-acknowledge a member for the next game).

### D2: The room resets when the ack condition flips true, checked at the three mutations that can satisfy it

Condition: phase is `game_over` and every connected member's id is in `playAgainMemberIds`. Only three mutations can flip it from false to true — a `play_again` ack, a disconnect (removes an un-acked blocker), a leave (removes an un-acked blocker) — so `maybeResetToLobby(room)` runs in exactly those handlers, before the broadcast. `join_room` and `rejoin_room` can only make it false (a joiner/rejoiner is un-acked or restores an existing ack), so no check there. Zero-connected rooms never see this path: the disconnect/leave handlers delete them first.

Reset contents: `round = -1`, `scrambles = []`, `results.clear()`, `playAgainMemberIds.clear()`. Settings and the member list are untouched. Phase then derives to `lobby` on the same broadcast — no stored transition. `start_game` needs no new guard: its existing `scrambles.length > 0` check already rejects starts during the window and re-allows them after the reset clears scrambles.

### D3: Frozen final leaderboard, owned by the broadcast funnel

`Room` gains `finalLeaderboard: LeaderboardEntry[] | null`. A tiny sync step at the top of `broadcastRoomState` owns its whole lifecycle: if the derived phase is `game_over`, capture the live `calculateLeaderboard(room)` once (if not already captured); otherwise clear it. `snapshotOf` uses `room.finalLeaderboard ?? calculateLeaderboard(room)`.

Why a stored copy at all: the user's "results page stays static" requirement conflicts with live calculation, which iterates `room.members` — a leave (removal) would drop a row and a mid-window join would add a nulls row while others still view results. Capturing at game-over entry decouples the results view from membership for the window's duration. This is a second deliberate stored exception to derived-over-stored (alongside `hostMemberId`), with a lifecycle confined to the window: cleared on any phase exit, recaptured on re-entry. Alternative rejected: deriving the window's leaderboard from a parallel "departed members" structure — more state, same outcome.

The existing rejoin-reopens-the-round edge interacts here: a disconnected member with a short results row rejoining during the window flips the phase to `solving`, which clears the frozen board; when the round re-completes, a fresh capture includes their solve. The leaderboard is only ever frozen *within* one continuous game-over stretch, which is exactly what the room-sync spec requires.

### D4: `leave_room` = full removal; host passes by derivation, not by write

Handler: resolve room from the socket binding; splice the member out of `room.members` and delete their results entry; `socket.leave(roomId)` and clear `socket.data` (releasing the binding so the same tab can create/join another room without a reload); if zero members remain connected, delete the room (no broadcast — nobody is left), else run the reset check and broadcast. Removal automatically frees the nickname (`join_room`'s uniqueness check scans `room.members`).

No explicit `hostMemberId` reassignment: `deriveHostMemberId` already falls through to the earliest-joined connected member when the host member is absent from the list, and a removed member can never rejoin, so the pass is permanent with zero new host logic. Writing `hostMemberId` explicitly would produce observably identical behavior (the assignee *is* that earliest-joined member). Alternatives rejected: (a) explicit reassignment — redundant; (b) marking the leaver disconnected like a tab close — rejected by the user's decision (nickname must free up, member list must drop them).

### D5: Both new events are fire-and-forget

`play_again(): void` and `leave_room(): void` carry no ack callbacks, matching the other room-bound actions (`start_game`, `next_round`, `submit_solve`, `update_settings`); only the home-screen bootstrap actions ack. The leaving client cleans up optimistically (emit → `clearRoomSession()` → `resetRoom()` → `markRoomUnbound()` → navigate home). Socket.io preserves per-connection ordering, so a later `join_room` on the same socket is guaranteed to arrive after the leave that freed the binding. The acknowledging client does nothing local — the broadcast's snapshot switches its view.

### D6: Client view rule and the waiting lobby

`RoomContainer`: for phase `game_over`, render `Lobby` when the store's `memberId` is in `snapshot.playAgainMemberIds`, else `Results`. All other phases render as today (the ack list is ignored outside game over).

The lobby shown *during* the window (room still `game_over`) is a waiting state: the server already rejects `start_game` (scrambles non-empty) and `update_settings` (`round >= 0`) there, so the client gates Start and settings editing on `phase === "lobby"` instead of letting the user click into silent no-ops. The member list renders normally (leavers gone, disconnected members dimmed as today); members still on the results page appear connected, so a "waiting for X to return" hint or an un-acked badge is cosmetic (open question).

`Results.tsx` renders "Play Again" next to "Leave Room", both visible to every member. Play Again emits and does nothing else — the next snapshot moves this member to the lobby. Leave Room emits the new event, then performs today's local cleanup.

### D7: Mid-window joiners reuse the existing join rules unchanged

A joiner during the window gets the standard `round + 1` nulls results row (previous change's D5), which keeps them "done" for the derivation, so the phase stays `game_over`; they are not on the frozen leaderboard (it predates them) and their "Your Stats" section stays hidden (their nickname is absent from it). They see the results view until they acknowledge — the uniform rule the user chose — and as a connected un-acked member they hold the reset open until they do.

### D8: Protocol additions

```
Client -> Server (added):  play_again() / leave_room()
RoomSnapshot (added):      playAgainMemberIds: string[]
Room (server, added):      playAgainMemberIds: Set<string>, finalLeaderboard: LeaderboardEntry[] | null
```

No existing signature changes; old clients ignore the new snapshot field and never emit the new events.

## Risks / Trade-offs

- [Leave event lost between click and delivery (transport drop)] → degrades to today's disconnect semantics: the member is marked disconnected, nickname stays reserved until the room dies. Accepted at party scale; a retry/ack protocol would be over-engineering.
- [A joiner during the window lands on results of a game they didn't play] → uniform "results until ack" rule per the user's decision; one click moves them on. An auto-lobby special case for joiners was rejected as extra state for a rare path.
- [Stored `finalLeaderboard` can drift from live room facts] → lifecycle is confined to the game-over window and owned by one sync point; any phase exit clears it, re-entry recaptures.
- [Waiting lobby shows disabled-looking controls] → aligned with the server's actual rejections; presentation of the waiting state is cosmetic.
- [Snapshot grows by the ack list] → negligible (member-id strings at party scale).
- [Acked member briefly sees the solving view if a rejoin reopens the final round] → existing edge, self-heals when the round re-completes; no new handling.

## Migration Plan

Additive protocol inside one monorepo; deploy server and client together as always. No data migration (rooms are in-memory). Rollback: redeploy the previous pair — rooms in the game-over window fall back to the dead-end results page, same as before this change.

## Open Questions

- Waiting-lobby presentation: plain disabled controls, a "waiting for players" hint, or a badge on un-acked members in the member list? (Cosmetic; any satisfies the specs.)
- Button order on the results page: "Play Again" before or after "Leave Room"? (Cosmetic; "next to Leave Room" is the only constraint.)
