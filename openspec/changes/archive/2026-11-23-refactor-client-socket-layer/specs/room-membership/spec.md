# Spec Delta

## ADDED Requirements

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
