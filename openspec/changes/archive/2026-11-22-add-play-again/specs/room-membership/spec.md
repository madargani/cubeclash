# Spec Delta

## ADDED Requirements

### Requirement: Explicit leave removes the member
A member SHALL be able to leave the room explicitly. Leaving SHALL remove the member from the room entirely: the member no longer appears in the room's member list, the nickname becomes available to new joiners, the member's results no longer appear on the live leaderboard, and the member's connection binding to the room is released. A leave SHALL NOT alter the results view of a game that has already ended.

#### Scenario: Leaver's nickname is freed
- **WHEN** a member leaves the room and a new joiner then requests the leaver's nickname
- **THEN** the join is accepted

#### Scenario: Leaver's results stay on the ended game's results view
- **WHEN** a member leaves after the game has ended
- **THEN** the results still viewed by the remaining members show the leaver's row

#### Scenario: Same session joins another room
- **WHEN** a member leaves and then joins a different room without reloading
- **THEN** the join is accepted because the leave released the previous binding

#### Scenario: Last member leaves
- **WHEN** the final member leaves the room
- **THEN** the room is deleted and subsequent join or rejoin attempts for it fail

### Requirement: Host role passes when the host leaves
When the leaving member holds the host role, the host role SHALL pass to the earliest-joined connected member and SHALL NOT return to the leaver, whose membership is removed. The existing pass-while-disconnected rule SHALL continue to govern the new host's own disconnects and rejoins.

#### Scenario: Host leaves while others are present
- **WHEN** the host leaves the room while other members are connected
- **THEN** snapshots identify the earliest-joined connected member as the host, and that member can start a new game after the room returns to the lobby

#### Scenario: Former host rejoins as a new member
- **WHEN** the former host later joins the room again as a new member
- **THEN** they do not regain the host role

## MODIFIED Requirements

### Requirement: Room association via connection
After joining, a member's subsequent messages (starting the game, advancing a round, submitting a solve, updating settings, acknowledging Play Again, leaving the room) SHALL be applied to the room bound to their connection and SHALL NOT carry a room identifier. A game-action message from a socket not bound to a room SHALL have no effect.

#### Scenario: Solve submission without a room argument
- **WHEN** a bound member submits a solve
- **THEN** the result is recorded in the room bound to their connection

#### Scenario: Socket bound to no room
- **WHEN** a socket that never joined a room emits a game action
- **THEN** no room state changes

#### Scenario: Leave from an unbound socket
- **WHEN** a socket that never joined a room emits a leave action
- **THEN** no room state changes
