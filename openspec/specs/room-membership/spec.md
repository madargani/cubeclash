# room-membership Specification

## Purpose

Defines how members hold a stable identity within a room, how that identity survives disconnects and page reloads, and how host role and room lifetime are governed by connection state.

## Requirements

### Requirement: Stable member identity
Each room member SHALL be identified by a server-issued member id that is independent of the socket connection. Solve results SHALL remain associated with the member's id across disconnects, and a member who rejoins SHALL resume their existing results.

#### Scenario: Results survive a page reload
- **WHEN** a member reloads the page mid-round and rejoins the room
- **THEN** their previously submitted results are still theirs, and a solve submitted after rejoining is appended to their existing results

### Requirement: Rejoin with persisted credentials
The client SHALL persist `roomId`, `memberId`, and `nickname` for the current room in sessionStorage and SHALL attempt to rejoin automatically when the application loads with stored credentials. A successful rejoin SHALL restore membership and mark the member connected; a failed rejoin (room deleted or member unknown) SHALL clear the stored credentials and leave the member at the home screen.

#### Scenario: Refresh during a game
- **WHEN** a member reloads the page while a game is in progress
- **THEN** they rejoin the room automatically and land in the view matching the current phase

#### Scenario: Stale credentials
- **WHEN** the application loads with credentials for a room that no longer exists
- **THEN** the rejoin is rejected, the stored credentials are cleared, and the home screen is shown

### Requirement: One connection per member
A rejoin attempt for a member id that is currently connected SHALL be rejected with an error, leaving the existing connection bound.

#### Scenario: Second browser tab
- **WHEN** a member with an active connection opens a second tab that attempts to rejoin with the same credentials
- **THEN** the second tab receives an error and is not bound to the member

### Requirement: Unique nicknames
A join SHALL be rejected when the requested nickname is already used by any member of the room, whether that member is connected or not.

#### Scenario: Nickname collision with a disconnected member
- **WHEN** a new joiner requests a nickname held by a disconnected member
- **THEN** the join is rejected with an error

### Requirement: Connection status tracking
On disconnect, a member SHALL be marked disconnected rather than removed. A disconnected member's past results SHALL remain on the leaderboard, and a successful rejoin SHALL mark the member connected again.

#### Scenario: Closing the tab mid-round
- **WHEN** a connected member closes their tab while a round is being solved
- **THEN** other members' snapshots show that member as disconnected, and that member's submitted results remain on the leaderboard

### Requirement: Effective host
The host role SHALL belong to the room's host member whenever that member is connected. While the host member is disconnected, the role SHALL pass to the earliest-joined connected member, and SHALL return to the host member upon their rejoin. Host-privileged actions (starting the game, advancing rounds, changing settings) SHALL be permitted only for the member currently holding the host role.

#### Scenario: Host refreshes
- **WHEN** the host reloads the page during the game and rejoins
- **THEN** they retain the host role and host controls remain available to them

#### Scenario: Host abandons the room
- **WHEN** the host disconnects and does not rejoin
- **THEN** snapshots identify the earliest-joined connected member as host, and that member can perform host-privileged actions

### Requirement: Room deletion on last disconnect
A room SHALL be deleted when it has no connected members. A host's disconnect alone SHALL NOT delete the room or affect other members' connections.

#### Scenario: Host refreshes while others are present
- **WHEN** the host disconnects while other members are connected
- **THEN** the room survives, other members keep playing, and the room state remains available

#### Scenario: Last member leaves
- **WHEN** the final connected member disconnects
- **THEN** the room is deleted and subsequent rejoin attempts for it fail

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

### Requirement: Bounded acknowledgment for room requests
A request that expects an acknowledgment (`create_room`, `join_room`, `rejoin_room`) SHALL be bounded by a client timeout. When no acknowledgment arrives within that bound, the client SHALL surface an error and SHALL NOT retry the request automatically, because the request's outcome is unknown. An acknowledgment that arrives after the bound SHALL NOT undo the surfaced error. Requests without an acknowledgment SHALL NOT be subject to this bound.

#### Scenario: Join request goes unacknowledged
- **WHEN** a member submits a `join_room` request and the server does not acknowledge it within the bound
- **THEN** the client surfaces an error and does not automatically re-send the request

#### Scenario: Rejoin request goes unacknowledged
- **WHEN** the client attempts to rejoin with persisted credentials and the server does not acknowledge within the bound
- **THEN** the client surfaces an error instead of waiting indefinitely, and leaves the stored credentials in place

#### Scenario: Late acknowledgment is ignored
- **WHEN** an acknowledgment arrives after the client has already surfaced a timeout error
- **THEN** the timeout error remains, and no additional request is sent

#### Scenario: Fire-and-forget requests are unaffected
- **WHEN** a client sends a request that has no acknowledgment callback, such as starting a game or submitting a solve
- **THEN** no client timeout applies to that request
