# Tasks

## 1. Unify the ack type and update the server contract

- [x] 1.1 In `packages/types/src/index.ts`, add `AckErrorCode` and `RoomAck`, delete `SocketCallbackResponse`, and change the `create_room`, `join_room`, and `rejoin_room` callback signatures to `(ack: RoomAck) => void`; verify `grep -rn "SocketCallbackResponse" --include="*.ts" --include="*.tsx" . --exclude-dir=node_modules --exclude-dir=dist` returns no matches.
- [x] 1.2 Update `create_room` in `apps/server/src/handlers/roomHandlers.ts` to call `callback({ memberId })` on success (no `roomId`) and `callback({ error, code })` on failure; verify `npm run build -w server` typechecks the handler.
- [x] 1.3 Update `join_room` to emit the uniform ack with codes `already_in_room`, `room_not_found`, and `nickname_taken`; verify `npm run build -w server` passes.
- [x] 1.4 Update `rejoin_room` to return `{ memberId }` on success and codes `room_not_found`, `member_not_found`, and `already_connected` on failure; verify `npm run build -w server` passes.
- [x] 1.5 Run `npm run build -w server` and confirm all three handlers compile against `RoomAck` with no casts or `any`.

## 2. Collapse client ack types and move membership finalization to the snapshot

- [x] 2.1 In `apps/client/src/socket/actions.ts`, replace `CreateRoomResponse` / `JoinRoomResponse` / `RejoinRoomResponse` with `RoomAck`, and make the timeout path resolve `{ error: ACK_TIMEOUT_MESSAGE, code: "timeout" }` while keeping the `settled` late-ack guard; verify `grep -n "SocketCallbackResponse\|CreateRoomResponse\|JoinRoomResponse\|RejoinRoomResponse" apps/client/src/socket/actions.ts` returns no matches.
- [x] 2.2 Update `apps/client/src/hooks/home/useHomeActions.ts` so a success ack only sets `memberId`, `nickname`, and `roomBound`, and errors branch on `code`; verify the file no longer imports `saveRoomSession` or calls `navigate`.
- [x] 2.3 Update `apps/client/src/socket/useSocketBridge.ts` to save the session (`roomId` from the snapshot, `memberId`/`nickname` from the store) and navigate to `/room` when a snapshot arrives while `roomBound`, and to preserve credentials on `already_connected` / `timeout` by code; verify rejoin handling still clears the session only for stale-credential codes.
- [x] 2.4 Handle the reverse ordering defensively: in the create/join ack handler, finalize (save + navigate) when `useGameStore.getState().room` is already populated, so a snapshot that lands before the ack is not ignored; verify by inspection that both orderings reach the same finalize path.
- [x] 2.5 Update the `Sending Events` snippet in `apps/client/README.md` to show `RoomAck` and current event signatures; verify the documented paths and arguments match `apps/client/src/socket/actions.ts`.
- [x] 2.6 Run `npm run build -w client` and `npm run lint -w client`; verify no unused response types or imports remain.

## 3. Integration verification

- [x] 3.1 Create a room and verify the session is written only after the first `room_state`, the client lands on `/room` without bouncing to `/`, and a reload rejoins with the stored `roomId`/`memberId`.
- [x] 3.2 Join a room by code and verify the same snapshot-driven navigation, then reload mid-game and confirm automatic rejoin and the correct phase view.
- [x] 3.3 Open a second tab with the same credentials and verify `code: "already_connected"` preserves the session and shows the error, while a deleted room/unknown member clears it.
- [x] 3.4 Simulate a missing ack (stop the server or block the response) and verify the UI shows a timeout error within the bound, sends no duplicate request, and keeps credentials on rejoin; confirm a late ack does not override the error.
- [x] 3.5 Verify fire-and-forget actions (`start_game`, `submit_solve`, `play_again`, `leave_room`) still have no timeout and work unchanged.
- [x] 3.6 Run `npm run build -w server`, `npm run build -w client`, `npm run lint -w client`, and `openspec validate unify-room-ack-contract --strict`.

## Workflow follow-up

- Review the change against the internal ack contract described in `design.md`.
- Archive the change with the project's archive workflow after implementation is accepted.
