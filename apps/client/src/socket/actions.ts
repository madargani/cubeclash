import { socket } from "@/socket/client";
import type { RoomAck, RoomSettings } from "@cubeclash/types";

/** How long an ack-based room request may wait before surfacing an error. */
export const ACK_TIMEOUT = 5000;

export const ACK_TIMEOUT_MESSAGE = "Request timed out";

/**
 * Runs an ack-based emit with a bounded wait.
 *
 * `socket.timeout` delivers an error to the ack callback when no response
 * arrives in time; we map that to the failure branch of `RoomAck` with the
 * `timeout` code so callers branch on `"error" in ack` exactly as for a
 * server-side rejection. The `settled` guard ignores a late acknowledgment,
 * and nothing is retried automatically (design D5).
 */
function emitWithAck(
  emit: (ack: (error: Error | null, response: RoomAck) => void) => void,
  callback: (response: RoomAck) => void,
) {
  let settled = false;

  emit((error, response) => {
    if (settled) return;
    settled = true;

    if (error) {
      callback({ error: ACK_TIMEOUT_MESSAGE, code: "timeout" });
      return;
    }

    callback(response);
  });
}

export function createRoom(
  nickname: string,
  callback: (ack: RoomAck) => void,
) {
  emitWithAck(
    (ack) => socket.timeout(ACK_TIMEOUT).emit("create_room", nickname, ack),
    callback,
  );
}

export function joinRoom(
  nickname: string,
  roomId: string,
  callback: (ack: RoomAck) => void,
) {
  emitWithAck(
    (ack) => socket.timeout(ACK_TIMEOUT).emit("join_room", nickname, roomId, ack),
    callback,
  );
}

export function startGame() {
  socket.emit("start_game");
}

export function nextRound() {
  socket.emit("next_round");
}

export function submitSolve(time: number) {
  socket.emit("submit_solve", time);
}

export function updateSettings(settings: RoomSettings) {
  socket.emit("update_settings", settings);
}

export function playAgain() {
  socket.emit("play_again");
}

/**
 * Host-only soft reset of an Endless match, available between rounds.
 *
 * The server acknowledges invalid invocations (not host, wrong phase)
 * with the standard ack error contract; a valid reset arrives to every
 * client through the usual room_state broadcast, so the callback is
 * optional and defaults to ignoring the ack.
 */
export function backToLobby(callback: (ack: RoomAck) => void = () => {}) {
  emitWithAck(
    (ack) => socket.timeout(ACK_TIMEOUT).emit("back_to_lobby", ack),
    callback,
  );
}

export function leaveRoom() {
  socket.emit("leave_room");
}
