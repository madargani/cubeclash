# Proposal

## Why

The client's socket layer has grown organically: connection creation, emit wrappers, event subscriptions, rejoin bootstrap, and room-bound tracking are spread across `src/socket.ts`, a hook-shaped action module, a sync hook, and a mutable module-level flag. The scattered shape makes the connection's lifetime hard to reason about, couples non-React code to hooks, and leaves two robustness gaps: a connection that is already open before listeners attach never triggers rejoin, and an ack that never arrives leaves the UI waiting forever.

## What Changes

- Move the mutable `roomBound` flag from `src/lib/roomBinding.ts` into the zustand game store so all socket-derived state lives in one place.
- Introduce a typed `useSocketEvent` subscription hook and a single `useSocketBridge` that registers every `server → client` listener exactly once, mounted in the app shell.
- Add a mount-time `socket.connected` check so the rejoin/bootstrap path runs even if the `connect` event fired before listeners were attached.
- Convert `useSocketActions` hook wrappers into plain module functions and relocate the socket layer into `src/socket/`.
- Add bounded acknowledgment handling for ack-based room requests (`create_room`, `join_room`, `rejoin_room`): a request that receives no acknowledgment within a timeout surfaces an error instead of hanging, and is not retried automatically.
- No change to the connection model itself: one connection per page load, persisting across client-side navigation and replaced on reload.

## Capabilities

### New Capabilities

None. This change does not introduce a new externally specified capability; it reorganizes the client implementation.

### Modified Capabilities

- `room-membership`: adds a bounded-acknowledgment requirement for room requests. The client surfaces an error when `create_room`, `join_room`, or `rejoin_room` receives no acknowledgment within a bounded time, rather than waiting indefinitely or retrying automatically.

## Impact

- Client source only: `src/socket.ts`, `src/hooks/room/useSocketActions.ts`, `src/hooks/room/useRoomSync.ts`, `src/hooks/home/useHomeActions.ts`, `src/hooks/global/useGameStore.ts`, `src/lib/roomBinding.ts`, `src/App.tsx`, and the view/lobby components that emit socket events.
- New client modules under `src/socket/`; `src/lib/roomBinding.ts` is deleted.
- No server, API, event-payload, or dependency changes. Socket event names and payload types in `@cubeclash/types` stay as they are.
- Client README references to the old module names are updated.
