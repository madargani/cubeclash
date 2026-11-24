import Results from "@/components/views/Results";

import Leaderboard from "@/components/views/Leaderboard";
import Lobby from "@/components/views/Lobby";
import Timer from "@/components/views/Timer";
import {
  useMemberId,
  usePlayAgainMemberIds,
  useRoomSnapshot,
} from "@/hooks/global/useGameStore";
import { useEffect } from "react";
import { useNavigate } from "react-router";

function RoomContainer() {
  const room = useRoomSnapshot();
  const memberId = useMemberId();
  const playAgainMemberIds = usePlayAgainMemberIds();
  const navigate = useNavigate();

  useEffect(() => {
    if (!room) navigate("/");
  }, [room, navigate]);

  if (!room) return null;

  switch (room.phase) {
    case "lobby":
      return <Lobby />;
    case "solving":
      return <Timer />;
    case "round_done":
      return <Leaderboard />;
    case "game_over":
      // A member sees the lobby once they have acknowledged Play Again;
      // everyone else keeps seeing the results (design D6)
      return playAgainMemberIds.includes(memberId) ? <Lobby /> : <Results />;
  }
}

export default RoomContainer;
