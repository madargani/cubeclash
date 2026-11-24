import { useCallback } from "react";
import { useGameStoreActions, useNickname } from "../global/useGameStore";
import { createRoom, joinRoom } from "@/socket/actions";

export function useHomeActions() {
  const nickname = useNickname();
  const { setNickname, setMemberId, setHomeError, setRoomBound } =
    useGameStoreActions();

  const handleAckError = useCallback(
    (ack: { error: string; code: string }) => {
      setHomeError(ack.error);

      if (ack.code === "timeout" || ack.code === "already_connected") {
        // The request went unacknowledged or another tab owns this member:
        // keep any stored credentials so a later reload can still rejoin
        // (design D4/D5).
        return;
      }

      // Definitive rejection; nothing was persisted, so there is nothing
      // to preserve.
    },
    [setHomeError],
  );

  const handleCreateRoom = useCallback(
    (fallbackUsername?: string) => {
      const finalNickname = nickname || fallbackUsername;
      if (!finalNickname) return;

      setNickname(finalNickname);
      setHomeError(null);

      createRoom(finalNickname, (ack) => {
        if ("error" in ack) {
          handleAckError(ack);
          return;
        }

        // Identity and binding only: the snapshot handler in the bridge
        // persists the session and navigates (design D3).
        setMemberId(ack.memberId);
        setNickname(finalNickname);
        setRoomBound(true);
      });
    },
    [
      nickname,
      handleAckError,
      setNickname,
      setMemberId,
      setHomeError,
      setRoomBound,
    ],
  );

  const handleJoinRoom = useCallback(
    (fallbackUsername?: string, roomId?: string) => {
      const finalNickname = nickname || fallbackUsername;
      if (!finalNickname || !roomId) return;

      setNickname(finalNickname);
      setHomeError(null);

      joinRoom(finalNickname, roomId, (ack) => {
        if ("error" in ack) {
          handleAckError(ack);
          return;
        }

        setMemberId(ack.memberId);
        setNickname(finalNickname);
        setRoomBound(true);
      });
    },
    [
      nickname,
      handleAckError,
      setNickname,
      setMemberId,
      setHomeError,
      setRoomBound,
    ],
  );

  return { handleCreateRoom, handleJoinRoom };
}
