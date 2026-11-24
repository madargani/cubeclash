# Proposal

## Why

The socket layer now uses bounded acknowledgments, but the three room acks carry inconsistent, over-shaped payloads: `create_room` returns `{ roomId, memberId }`, `join_room` returns `{ memberId }`, and `rejoin_room` returns `null`, all wrapped in `{ status, data }`. The `roomId` in the create ack is redundant — it arrives in the very next `room_state` snapshot — and the wrapper forces nested `data` access plus string comparison of error messages to distinguish rejection reasons such as "Already connected". A single uniform ack shape removes that asymmetry.

## What Changes

- Replace `SocketCallbackResponse<T>` with one `RoomAck` union: `{ memberId: string }` on success or `{ error: string; code: AckErrorCode }` on failure.
- Make all three ack-based requests (`create_room`, `join_room`, `rejoin_room`) return the same type; `create_room` no longer returns `roomId`.
- Persist the room session and navigate to `/room` when the first `room_state` snapshot arrives, instead of during the create/join ack. This also removes the current window where `RoomContainer` can mount with no room snapshot and bounce back to `/`.
- Replace error-message string matching with stable error codes covering room not found, nickname taken, already in a room, already connected, and acknowledgment timeout. Human-readable messages are retained for display.
- Keep the existing bounded-acknowledgment behavior: a timeout still surfaces an error and is never retried automatically.
- **BREAKING** (internal): the ack wire contract changes, so the server and client must ship together. No external API is exposed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a refactor of the internal ack contract and client-side timing; `room-membership` and `room-sync` behavior is unchanged. The change sets `skip_specs: true` because no spec-level behavior changes.

## Impact

- `packages/types/src/index.ts`: remove `SocketCallbackResponse`, add `RoomAck` / `AckErrorCode`, update `ClientToServerEvents` ack signatures.
- `apps/server/src/handlers/roomHandlers.ts`: emit the uniform ack shape with error codes for `create_room`, `join_room`, `rejoin_room`.
- `apps/client/src/socket/actions.ts`: collapse the per-request response types and map timeouts to the `timeout` code.
- `apps/client/src/hooks/home/useHomeActions.ts`: ack only records identity and binding; no session save or navigation.
- `apps/client/src/socket/useSocketBridge.ts`: persist the session and navigate on the first `room_state` after a successful create/join; keep the existing rejoin bootstrap.
- Builds on the completed `refactor-client-socket-layer` change; no changes to connection lifetime, snapshot payloads, or server room logic.
