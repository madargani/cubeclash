import type { Server, Socket } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
} from "@cubeclash/types";
import {
  acknowledgePlayAgain,
  addResult,
  addScramble,
  backToLobby,
  canStartNextRound,
  getRoom,
  getCurrentRound,
  incrementRound,
  maybeResetToLobby,
  startGame,
} from "../rooms.js";
import { generateScramble } from "../types/scramble.js";
import {
  broadcastRoomState,
  deriveHostMemberId,
  derivePhase,
} from "../snapshot.js";

type CubeClashSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

type CubeClashServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

export function registerGameHandlers(
  socket: CubeClashSocket,
  io: CubeClashServer,
) {
  socket.on("start_game", async () => {
    const { roomId, memberId } = socket.data;
    if (roomId === undefined || memberId === undefined) return;

    const room = getRoom(roomId);
    if (!room) return;

    // Only the effective host can start the game
    if (deriveHostMemberId(room) !== memberId) return;

    // check if game already started
    if (room.scrambles.length > 0) return;

    startGame(room.id);
    const scramble = await generateScramble(room.settings.event);
    addScramble(room.id, scramble);

    broadcastRoomState(io, room);

    console.log(`Room ${roomId} started game`);
  });

  socket.on("next_round", async () => {
    const { roomId, memberId } = socket.data;
    if (roomId === undefined || memberId === undefined) return;

    const room = getRoom(roomId);
    if (!room) return;

    // Only the effective host can advance rounds
    if (deriveHostMemberId(room) !== memberId) return;

    if (!canStartNextRound(roomId)) {
      console.log(
        `Room ${roomId} attempted to start next round but max rounds reached`,
      );
      return;
    }

    const success = incrementRound(roomId);
    if (!success) return;

    const currentRound = getCurrentRound(roomId);
    const scramble = await generateScramble(room.settings.event);
    addScramble(room.id, scramble);

    broadcastRoomState(io, room);

    console.log(`Room ${roomId} started round ${currentRound + 1}`);
  });

  socket.on("submit_solve", (time) => {
    const { roomId, memberId } = socket.data;
    if (roomId === undefined || memberId === undefined) return;

    const room = getRoom(roomId);
    if (!room) return;

    addResult(roomId, memberId, time);

    console.log(
      `Member ${memberId} completed solve in ${time.toFixed(2)} seconds`,
    );

    broadcastRoomState(io, room);
  });

  socket.on("play_again", () => {
    const { roomId, memberId } = socket.data;
    if (roomId === undefined || memberId === undefined) return;

    const room = getRoom(roomId);
    if (!room) return;

    // Play Again only applies while the game is over (design D1)
    if (derivePhase(room) !== "game_over") return;

    // Idempotent: a duplicate acknowledgment changes nothing and emits nothing
    if (!acknowledgePlayAgain(roomId, memberId)) return;

    maybeResetToLobby(room);
    broadcastRoomState(io, room);

    console.log(`Member ${memberId} acknowledged play again in room ${roomId}`);
  });

  socket.on("back_to_lobby", (callback) => {
    const { roomId, memberId } = socket.data;
    if (roomId === undefined || memberId === undefined) return;

    const room = getRoom(roomId);
    if (!room) {
      callback({ error: "Room not found", code: "room_not_found" });
      return;
    }

    // Only the effective host can reset the room
    if (deriveHostMemberId(room) !== memberId) {
      callback({ error: "Only the host can do this", code: "not_host" });
      return;
    }

    // A soft reset only applies between rounds of an Endless match;
    // the game-over flow (play again) is untouched
    if (!backToLobby(room)) {
      callback({
        error: "Back to lobby is only available between rounds of an Endless match",
        code: "wrong_phase",
      });
      return;
    }

    broadcastRoomState(io, room);
    callback({ memberId });

    console.log(`Room ${roomId} returned to lobby by host ${memberId}`);
  });
}
