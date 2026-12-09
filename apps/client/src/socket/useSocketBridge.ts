import { useCallback } from "react";
import { useNavigate } from "react-router";
import type { RoomSnapshot } from "@cubeclash/types";
import { useGameStoreActions, useGameStore } from "@/hooks/global/useGameStore";
import { useSocketEvent } from "./useSocketEvent";

/**
 * All inbound server → client wiring, mounted exactly once in `App`.
 *
 * Snapshot-driven finalization (design D3): a successful create/join ack only
 * records identity and `roomBound`; the first `room_state` snapshot navigates
 * to `/room`. `roomBound` is always read via `useGameStore.getState()` so
 * callbacks never capture a stale flag and it stays out of effect
 * dependencies (design D2 of `refactor-client-socket-layer`).
 */
export function useSocketBridge() {
  const navigate = useNavigate();
  const {
    setRoom,
    setRoomBound,
  } = useGameStoreActions();

  const onRoomState = useCallback(
    (snapshot: RoomSnapshot) => {
      setRoom(snapshot);

      if (!useGameStore.getState().roomBound) return;

      // Idempotent while already on /room.
      navigate("/room");
    },
    [navigate, setRoom],
  );

  const onDisconnect = useCallback(() => {
    setRoomBound(false);
  }, [setRoomBound]);

  useSocketEvent("room_state", onRoomState);
  useSocketEvent("disconnect", onDisconnect);
}
