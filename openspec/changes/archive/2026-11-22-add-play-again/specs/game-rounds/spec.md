# Spec Delta

## ADDED Requirements

### Requirement: Per-member Play Again acknowledgment
After the game ends, each member SHALL be able to acknowledge a Play Again action, regardless of host role. An acknowledgment SHALL return only that member to the lobby; it SHALL NOT move any other member, and members who have not acknowledged SHALL continue to see the game's results until they themselves acknowledge.

#### Scenario: One member returns alone
- **WHEN** the game is over and one member acknowledges Play Again
- **THEN** that member is back in the lobby while the room remains in the game-over state for everyone else

#### Scenario: Not tied to the host
- **WHEN** a member who does not hold the host role acknowledges Play Again
- **THEN** the acknowledgment is accepted the same as the host's

### Requirement: Room resets when every connected member has acknowledged
The room SHALL remain in the game-over state until every connected member has acknowledged Play Again. When the last unacknowledged connected member acknowledges, the room SHALL reset to the lobby: the round, issued scrambles, all results, and the acknowledgments are cleared, while the settings and the member list are preserved. Disconnected members SHALL NOT block the reset.

#### Scenario: Last holdout acknowledges
- **WHEN** the only connected member who has not acknowledged Play Again acknowledges it
- **THEN** the room resets to the lobby and is ready to start a new game with the same members and settings

#### Scenario: Disconnected holdout does not block
- **WHEN** the only unacknowledged connected member disconnects
- **THEN** the room resets to the lobby for the remaining members

#### Scenario: Unacknowledged member who leaves does not block
- **WHEN** an unacknowledged member leaves the room and every remaining connected member has acknowledged
- **THEN** the room resets to the lobby

#### Scenario: Joiner during the window must acknowledge
- **WHEN** a member joins while the room is game over and every other connected member has acknowledged
- **THEN** the room waits in the game-over state until the joiner acknowledges Play Again

#### Scenario: Settings survive the reset
- **WHEN** the room resets to the lobby
- **THEN** the settings still hold the values chosen before the game

### Requirement: No new game while the room is game over
A new game SHALL NOT begin while the room remains in the game-over state.

#### Scenario: Start attempt during the window
- **WHEN** the host attempts to start a game while the room is in the game-over state
- **THEN** the start has no effect and the room's state is unchanged

#### Scenario: Start after the reset
- **WHEN** the room has reset to the lobby
- **THEN** the host can start a new game that runs with the room's settings
