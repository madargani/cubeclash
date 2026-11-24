# Tasks

## 1. Move `roomBound` into the game store

- [x] 1.1 Add `roomBound: boolean` (default `false`) and a `setRoomBound(bound)` action to `GameState` and the store initializer in `apps/client/src/hooks/global/useGameStore.ts`; verify `npm run build -w client` typechecks the new fields.
- [x] 1.2 Update `apps/client/src/hooks/home/useHomeActions.ts` to set bound state through the store action after a successful create/join, and remove the `roomBinding` import; verify `npm run lint -w client` passes with no unused imports.
- [x] 1.3 Update `apps/client/src/components/views/Results.tsx` to clear bound state through the store action on leave, and remove the `roomBinding` import; verify the leave handler still clears the session, resets the room, and navigates home.
- [x] 1.4 Update `apps/client/src/hooks/room/useRoomSync.ts` to set/unset bound state through the store action, reading it inside the connect handler via `useGameStore.getState().roomBound` (not a captured selector); verify `roomBound` is absent from the effect dependency array.
- [x] 1.5 Delete `apps/client/src/lib/roomBinding.ts`; verify `grep -rn "roomBinding\|markRoomBound\|markRoomUnbound" apps/client/src` returns no matches.
- [x] 1.6 Verify with `npm run build -w client` and `npm run lint -w client`, then manually confirm create → bound, reload → rejoin once, disconnect → unbound.

## 2. Relocate the socket client and convert actions to plain functions

- [x] 2.1 Move `apps/client/src/socket.ts` to `apps/client/src/socket/client.ts` and update every `@/socket` import; verify `grep -rn 'from "@/socket"' apps/client/src` finds no old-path imports and `npm run build -w client` passes.
- [x] 2.2 Move `apps/client/src/hooks/room/useSocketActions.ts` to `apps/client/src/socket/actions.ts`, convert the `useCallback` wrappers to plain exported functions, and update imports in `useHomeActions.ts`, `useRoomSync.ts`, `Lobby.tsx`, `Timer.tsx`, `Leaderboard.tsx`, `Results.tsx`, and `Settings.tsx`; verify no component calls a now-removed hook and `npm run build -w client` passes.
- [x] 2.3 Update `apps/client/README.md` module references and project tree (`useSocketActions.ts` → `socket/actions.ts`, socket client path); verify the documented paths exist in the repo.

## 3. Add subscription helpers and the single socket bridge

- [x] 3.1 Add `apps/client/src/socket/useSocketEvent.ts` with a typed `on`/`off` effect that cleans up with the same handler reference; verify `npm run build -w client` typechecks it against `ServerToClientEvents`.
- [x] 3.2 Rename `apps/client/src/hooks/room/useRoomSync.ts` to `apps/client/src/socket/useSocketBridge.ts`, register `room_state`, `connect`, and `disconnect` through `useSocketEvent`, and update `apps/client/src/App.tsx` to call `useSocketBridge`; verify the bridge is mounted exactly once and no other component registers these events.
- [x] 3.3 Add the mount-time `if (socket.connected) tryRejoin()` check plus an in-flight ref so a StrictMode double mount emits at most one `rejoin_room`; verify in dev that a fast reload rejoins and the console shows one rejoin attempt.
- [x] 3.4 Run `npm run build -w client` and `npm run lint -w client`; verify the `hooks/room/` tree contains only `useStackmat.ts` afterward.

## 4. Bound acknowledgment-based room requests

- [x] 4.1 Add `ACK_TIMEOUT` and an `emitWithAck` helper in `apps/client/src/socket/actions.ts` that maps a timeout to `{ status: "error", message: "Request timed out" }` using `socket.timeout(...)`; verify `createRoom`, `joinRoom`, and `rejoinRoom` use it and no fire-and-forget action changed.
- [x] 4.2 Update `useHomeActions.ts` and the bridge's rejoin path to handle the timeout error like any other error response, with no automatic re-emit; verify a simulated lost ack shows a home-screen error and leaves stored credentials intact for rejoin.
- [x] 4.3 Verify the bounded-acknowledgment spec scenarios: stop the server or block its ack, confirm the UI errors within the bound, confirm no duplicate request is sent, and confirm a late ack does not change the surfaced error.

## 5. Integration verification

- [x] 5.1 Verify client-side navigation (`/` ↔ `/room`) keeps the same socket connection, while a page reload creates a new connection and rejoins via `sessionStorage`; confirm the socket id changes only across the reload.
- [x] 5.2 Verify a second tab reusing the same credentials receives `"Already connected"` and keeps its credentials, and verify a stale session clears both credentials and bound state.
- [x] 5.3 Verify reconnect after a network interruption restores the room automatically and listeners still receive `room_state`.
- [x] 5.4 Verify leave-room keeps the socket open and a subsequent create/join from the home screen works without a reload.
- [x] 5.5 Run `npm run build -w client`, `npm run lint -w client`, and `openspec validate refactor-client-socket-layer --strict`.

## Workflow follow-up

- Review the completed change against the room-membership delta spec.
- Archive the change with the project's archive workflow once implementation is accepted.
