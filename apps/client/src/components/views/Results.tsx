import {
  useLeaderboard,
  useScrambles,
  useNickname,
  useGameActions,
} from "@/hooks/global/useGameStore";
import { formatTime } from "@/lib/utils";
import { clearRoomSession } from "@/lib/roomSession";
import { useSocketActions } from "@/hooks/room/useSocketActions";
import { markRoomUnbound } from "@/lib/roomBinding";
import { Text } from "../retroui/Text";
import { Table } from "../retroui/Table";
import { Button } from "../retroui/Button";
import { useNavigate } from "react-router";

function formatSolves(rounds: (number | null)[]): string {
  const validTimes = rounds.filter((t): t is number => t != null && t > 0);
  if (validTimes.length === 0) return "--";

  // Get index of best and worst times
  // worst index is dnf if there is a dnf
  const best = rounds.indexOf(Math.min(...validTimes));
  const worst = rounds.indexOf(Math.max(...validTimes));

  return rounds
    .map((time, index) => {
      if (time === null) return "--";
      if (index === best) return `(${formatTime(time)})`;
      if (index === worst) return `(${formatTime(time)})`;
      return formatTime(time);
    })
    .join(" | ");
}

function Results() {
  const leaderboard = useLeaderboard();
  const scrambles = useScrambles();
  const nickname = useNickname();
  const { resetRoom } = useGameActions();
  const { playAgain, leaveRoom } = useSocketActions();
  const navigate = useNavigate();

  // Find current user's entry in leaderboard
  const currentUser = leaderboard.find((entry) => entry.name === nickname);

  // Get top 5 placers
  const top5 = leaderboard.slice(0, 5);

  const handleLeaveRoom = () => {
    leaveRoom();
    clearRoomSession();
    resetRoom();
    markRoomUnbound();
    navigate("/");
  };

  return (
    <main className="h-screen flex items-center justify-center">
      <div className="h-fit p-8 md:min-w-200 flex flex-col gap-4 items-center justify-center">
        <Text as="h1">Results</Text>

        {/* Top 5 Leaderboard */}
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>Rank</Table.Head>
              <Table.Head>Name</Table.Head>
              <Table.Head>Solves</Table.Head>
              <Table.Head>Average</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {top5.map((entry) => (
              <Table.Row key={entry.name}>
                <Table.Cell>{entry.rank}</Table.Cell>
                <Table.Cell>{entry.name}</Table.Cell>
                <Table.Cell className="text-sm">
                  {formatSolves(entry.rounds)}
                </Table.Cell>
                <Table.Cell>{formatTime(entry.average)}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>

        {/* Current User Stats with Solves */}
        {currentUser && (
          <div className="flex flex-col gap-2 w-full mt-4">
            <Text as="h2" className="text-xl">
              Your Stats
            </Text>
            <div className="flex gap-8 mb-4">
              <div>
                <Text className="text-sm opacity-70">Average</Text>
                <Text>{formatTime(currentUser.average)}</Text>
              </div>
              <div>
                <Text className="text-sm opacity-70">Best</Text>
                <Text>{formatTime(currentUser.best)}</Text>
              </div>
            </div>

            {scrambles.length > 0 && (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>Round</Table.Head>
                    <Table.Head>Scramble</Table.Head>
                    <Table.Head>Time</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {scrambles.map((scramble, idx) => (
                    <Table.Row key={idx}>
                      <Table.Cell>{idx + 1}</Table.Cell>
                      <Table.Cell className="max-w-48 truncate">
                        {scramble}
                      </Table.Cell>
                      <Table.Cell>
                        {formatTime(currentUser.rounds[idx])}
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            )}
          </div>
        )}

        <div className="self-end flex gap-4">
          <Button onClick={playAgain}>Play Again</Button>
          <Button onClick={handleLeaveRoom}>Leave Room</Button>
        </div>
      </div>
    </main>
  );
}

export default Results;
