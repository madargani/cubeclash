# Design

## Context

See `proposal.md` — Why. The socket layer from `refactor-client-socket-layer` is in place: `socket/client.ts` holds the singleton, `socket/actions.ts` wraps emits with `socket.timeout`, `socket/useSocketBridge.ts` owns inbound wiring, and `roomBound` lives in the zustand store. The three room acks still use `SocketCallbackResponse<T>` and are shaped differently per request. `RoomContainer` redirects to `/` whenever `room` is null (`RoomContainer.tsx:20-22`).

## Goals / Non-Goals

**Goals:**

- One ack type for all room requests: `{ memberId }` or `{ error, code }`.
- No redundant data in acks; the snapshot remains the authority for room state.
- Snapshot-driven session persistence and navigation, eliminating the null-room bounce.
- Machine-readable rejection reasons so the client never string-matches English text.

**Non-Goals:**

- Changing the connection lifetime, the bounded-timeout behavior, or the snapshot payload.
- Removing acks or switching membership to fire-and-forget.
- Adding protocol version negotiation; server and client are deployed from one repo.
- Changing server room logic, phases, or membership rules.

## Decisions

### D1. One `RoomAck` union, no generic wrapper

```ts
export type AckErrorCode =
  | "room_not_found"
  | "member_not_found"
  | "nickname_taken"
  | "already_in_room"
  | "already_connected"
  | "timeout";

export type RoomAck =
  | { memberId: string }
  | { error: string; code: AckErrorCode };
```

All three ack-based requests use it. Success is discriminated by `"error" in ack`. `SocketCallbackResponse<T>` is deleted.

- Rationale: removes the `status`/`data` nesting, removes three per-request types, and makes every call site branch the same way.
- Alternatives: keep `SocketCallbackResponse` and narrow `T`. Rejected: it preserves the nesting and still leaves `rejoin_room` returning `null`.

### D2. `create_room` does not return `roomId`

The ack returns only `memberId`; the client learns `roomId` from the first `room_state`. `join_room` and `rejoin_room` already work this way conceptually.

- Rationale: `roomId` is already in the broadcast that follows on the same socket, and the client does not need it to navigate — only to persist the session for reload recovery.
- Alternative: keep `{ roomId, memberId }` for atomic session saving. Rejected as the one asymmetry that forces three different types; the post-ack disconnect window is accepted (see Risks).

### D3. Finalize membership on the snapshot, not the ack

The create/join ack handler only records identity and binding:

```ts
if ("error" in ack) { setHomeError(ack.error); return; }
setMemberId(ack.memberId);
setNickname(finalNickname);
setRoomBound(true);
```

Session persistence and navigation move to `onRoomState` in the bridge:

```ts
setRoom(snapshot);
if (useGameStore.getState().roomBound) {
  if (!loadRoomSession()) {
    saveRoomSession({
      roomId: snapshot.roomId,
      memberId: useGameStore.getState().memberId,
      nickname: useGameStore.getState().nickname,
    });
  }
  navigate("/room");
}
```

To be robust against ordering, the ack handler also finalizes when `useGameStore.getState().room` is already populated (snapshot arrived first); otherwise the next snapshot completes it. This makes the flow independent of packet ordering, though the server emits the ack before the broadcast (`roomHandlers.ts:46-48`).

- Rationale: the snapshot is the source of truth, and navigating only when `room` exists removes the `RoomContainer` bounce that currently happens between the ack and the broadcast. Rejoin also navigates on its snapshot, so reload recovery no longer flashes home.
- Alternative: keep saving/navigating in the ack and source `roomId` from the snapshot later. Rejected: split state and keeps the bounce.

### D4. Stable error codes, human-readable messages retained

The server sends both `code` and `error`. The client switches on `code`; the message is display-only.

- Rationale: `useSocketBridge` currently compares `response.message === "Already connected"` and `ACK_TIMEOUT_MESSAGE`. A code makes credential preservation on the second-tab path explicit and immune to wording changes.
- Alternative: message-only. Rejected for the already-connected branch; other branches could tolerate it, but uniformity is cheaper.
- Codes are deliberately coarse. Adding a code is a type change; adding a message is not.

### D5. Timeout keeps the settled guard and maps to `code: "timeout"`

`emitWithAck` keeps ignoring late acknowledgments, but resolves to `{ error: "Request timed out", code: "timeout" }`. Callers treat it like any other rejection: no automatic re-emit, credentials preserved on rejoin, error shown on the home screen.

- Rationale: preserves the accepted bounded-ack behavior while fitting the new union.
- Alternative: keep the timeout message special-cased by string. Rejected as part of D4.

### D6. Server emits the same union; no version negotiation

`create_room`, `join_room`, and `rejoin_room` handlers call `callback({ memberId })` or `callback({ error, code })`. Since both ends come from the monorepo, the contract changes atomically.

- Rationale: the wire contract is internal; a version field or dual-shape support would add complexity with no consumer to protect.
- Alternative: optional fields for backwards compatibility. Rejected during pre-release development.

## Risks / Trade-offs

- [Connection drops after a success ack but before `room_state`] → the client cannot persist `roomId`; for `create_room` a sole-member room is deleted on the ensuing disconnect anyway (`roomHandlers.ts:172-174`), and for `join_room` the client already knows `roomId`. Accepted as a one-packet window.
- [Snapshot arrives before the ack handling sets `roomBound`] → finalization also runs from the ack handler when the store already has a room; otherwise the snapshot handler picks it up. Both paths write the same session shape.
- [Navigating on every snapshot] → guard with `roomBound`; an unbound client (left room, failed rejoin) never navigates. Re-navigating while already on `/room` is idempotent.
- [Error-code drift between server and client] → both use the exported `AckErrorCode` union; TypeScript fails the build if a handler emits an unknown code.
- [Session written more than once] → `loadRoomSession()` check avoids rewriting an existing session; rejoin paths keep theirs.
- [Stale `roomBound` in callbacks] → continue reading via `useGameStore.getState()`; keep it out of effect dependencies as established in the prior change.

## Migration Plan

Single client + server + types change, compiled together:

1. Update `packages/types` (add union, update event signatures, delete the old wrapper).
2. Update server handlers to emit the new shape and codes.
3. Update client actions, home actions, and the bridge; remove per-request response types.
4. Verify both workspaces build and run the manual scenarios.

Rollback is a revert of this change; no persisted data format changes (`sessionStorage` keeps the same `RoomSession` shape). The prior change remains valid and unchanged.
