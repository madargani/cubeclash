import { useLeaderboard, useCurrentRound, useIsHost, useSettings } from "@/hooks/global/useGameStore";
import { formatTime } from "@/lib/utils";
import { backToLobby, nextRound } from "@/socket/actions";
import { isEndlessMatch } from "@cubeclash/types";
import {
  formatAo,
  nextRoundButton,
  rollingWindowRounds,
  rollingWindowValues,
} from "./leaderboardColumns";
import { Text } from "../retroui/Text";
import { Table } from "../retroui/Table";
import { Button } from "../retroui/Button";

function Leaderboard() {
  const leaderboard = useLeaderboard();
  const isHost = useIsHost();
  const currentRound = useCurrentRound();
  const settings = useSettings();

  // Rolling window of the last five rounds, labelled with actual
  // round numbers so the table keeps a fixed width whether the match
  // is on round 1 or round 300
  const windowRounds = rollingWindowRounds(currentRound);
  const nextRoundLabel = nextRoundButton(settings.rounds, currentRound);

  return (
    <main className="h-screen flex items-center justify-center">
      <div className="h-fit p-8 md:min-w-200 flex flex-col gap-4 items-center justify-center">
        <Text as="h1">Leaderboard</Text>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>Rank</Table.Head>
              <Table.Head>Name</Table.Head>
              {windowRounds.map((round) => (
                <Table.Head key={round}>R{round + 1}</Table.Head>
              ))}
              <Table.Head>Best</Table.Head>
              <Table.Head>Average</Table.Head>
              <Table.Head>ao5</Table.Head>
              <Table.Head>ao12</Table.Head>
              <Table.Head>ao100</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {leaderboard.map((entry) => {
              // An Endless snapshot truncates the row to the window,
              // so times are read through the same helper that labels
              // the columns
              const windowValues = rollingWindowValues(
                entry.rounds,
                currentRound,
              );
              return (
                <Table.Row key={entry.name}>
                  <Table.Cell>{entry.rank}</Table.Cell>
                  <Table.Cell>{entry.name}</Table.Cell>
                  {windowRounds.map((round, index) => (
                    <Table.Cell key={round}>
                      {formatTime(windowValues[index] ?? null)}
                    </Table.Cell>
                  ))}
                  <Table.Cell>{formatTime(entry.best)}</Table.Cell>
                  <Table.Cell>{formatTime(entry.average)}</Table.Cell>
                  <Table.Cell>{formatAo(entry.ao5)}</Table.Cell>
                  <Table.Cell>{formatAo(entry.ao12)}</Table.Cell>
                  <Table.Cell>{formatAo(entry.ao100)}</Table.Cell>
                </Table.Row>
              );
            })}
          </Table.Body>
        </Table>
        {isHost && (
          <div className="flex gap-2 self-end">
            {isEndlessMatch(settings) && (
              <Button onClick={() => backToLobby()}>Back to Lobby</Button>
            )}
            {nextRoundLabel && (
              <Button onClick={nextRound}>{nextRoundLabel}</Button>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

export default Leaderboard;
