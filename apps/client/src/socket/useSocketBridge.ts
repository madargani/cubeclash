import { useCallback } from "react";
import { useNavigate } from "react-router";
import type { RoomSnapshot } from "@cubeclash/types";
import { useGameStoreActions, useGameStore } from "@/hooks/global/useGameStore";
import {
  clearRoomSession,
  loadRoomSession,
  saveRoomSession,
} from "@/lib/roomSession";
import { rejoinRoom } from "./actions";
import { useSocketEvent } from "./useSocketEvent";

/**
 * All inbound server → client wiring, mounted exactly once in `App`.
 *
 * Snapshot-driven finalization (design D3): a successful create/join ack only
 * records identity and `roomBound`; the first `room_state` snapshot persists
 * the session (the ack no longer carries `roomId`) and navigates to `/room`.
 * `roomBound` is always read via `useGameStore.getState()` so callbacks never
 * capture a stale flag and it stays out of effect dependencies (design D2 of
 * `refactor-client-socket-layer`).
 */
export function useSocketBridge() {
  const navigate = useNavigate();
  const {
    setRoom,
    setNickname,
    setMemberId,
    setRoomBound,
  } = useGameStoreActions();

  const onRoomState = useCallback(
    (snapshot: RoomSnapshot) => {
      setRoom(snapshot);

      if (!useGameStore.getState().roomBound) return;

      // One session per room: the rejoin bootstrap already wrote it.
      if (!loadRoomSession()) {
        saveRoomSession({
          roomId: snapshot.roomId,
          memberId: useGameStore.getState().memberId,
          nickname: useGameStore.getState().nickname,
        });
      }

      // Idempotent while already on /room.
      navigate("/room");
    },
    [navigate, setRoom],
  );

  const onDisconnect = useCallback(() => {
    setRoomBound(false);
  }, [setRoomBound]);

  const onConnect = useCallback(() => {
    if (useGameStore.getState().roomBound) return;

    const session = loadRoomSession();
    if (!session) return;

    rejoinRoom(session.roomId, session.memberId, (ack) => {
      if ("error" in ack) {
        if (ack.code === "timeout" || ack.code === "already_connected") {
          // The request went unacknowledged or another tab owns this member:
          // keep the credentials so a later reload can still rejoin
          // (design D4/D5).
          return;
        }

        // Room deleted or member unknown: stale credentials.
        clearRoomSession();
        return;
      }

      setRoomBound(true);
      setMemberId(ack.memberId);
      setNickname(session.nickname);
      // The next snapshot (or the current one) finalizes navigation.
    });
  }, [setRoomBound, setMemberId, setNickname]);

  useSocketEvent("room_state", onRoomState);
  useSocketEvent("disconnect", onDisconnect);
  useSocketEvent("connect", onConnect);
}
