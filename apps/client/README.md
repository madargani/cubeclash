# Client

React 19 frontend for CubeClash. Built with Vite, React Router 7, and Zustand.

## File Structure

```
src/
├── main.tsx                 # App entry point
├── App.tsx                  # Root component with router
├── index.css                # Global styles (Tailwind)
├── socket/
│   ├── client.ts            # Socket.io client instance
│   ├── actions.ts           # Emit socket events (plain functions)
│   ├── useSocketEvent.ts    # Typed event subscription helper
│   └── useSocketBridge.ts   # Inbound wiring, mounted once in App
├── hooks/
│   ├── global/
│   │   └── useGameStore.ts  # Zustand global state store
│   ├── home/
│   │   ├── useHomeActions.ts    # Home page actions
│   │   └── useRandomUsername.ts # Random nickname generator
│   └── room/
│       └── useStackmat.ts   # Stackmat timer integration
├── pages/
│   ├── Home.tsx             # Landing page (create/join room)
│   └── RoomContainer.tsx   # Wrapper for lobby/timer/leaderboard
├── components/
│   ├── home/
│   │   ├── CreateRoomButton.tsx
│   │   └── JoinRoomButton.tsx
│   ├── lobby/
│   │   ├── Settings.tsx
│   │   └── MemberList.tsx
│   └── views/
│       ├── Lobby.tsx       # Pre-game room view
│       ├── Timer.tsx       # Active solve timer
│       ├── Results.tsx      # Per-round results
│       └── Leaderboard.tsx # Final standings
│   └── retroui/            # Custom UI components
│       ├── Button.tsx
│       ├── Input.tsx
│       ├── Dialog.tsx
│       └── ...
└── lib/
    ├── roomSession.ts      # Reload-recovery credentials
    └── utils.ts            # Utility functions (cn, etc.)
```

## Socket Events

### Receiving Events (`socket/useSocketBridge.ts`)

The client subscribes to these server events:

```typescript
socket.on("member_joined", (nickname) => { ... });
socket.on("member_left", (nickname) => { ... });
socket.on("settings_changed", (settings) => { ... });
socket.on("start_round", (scramble, round) => { ... });
socket.on("round_done", (leaderboard) => { ... });
socket.on("game_over", (leaderboard, scrambles) => { ... });
```

The bridge registers every server event once via `useSocketEvent`, which manages cleanup on unmount.

### Sending Events (`socket/actions.ts` / `hooks/home/useHomeActions.ts`)

**All socket event handling in the client MUST go through the `src/socket/` layer.** Direct `socket.on()` or `socket.emit()` calls elsewhere in the codebase are forbidden — add an action or bridge instead. Actions are plain exported functions; React orchestration stays in `hooks/`.

```typescript
// Ack-based room requests: every callback receives a RoomAck —
//   { memberId: string } on success, or
//   { error: string, code: AckErrorCode } on failure
// Codes: "room_not_found" | "member_not_found" | "nickname_taken" |
//        "already_in_room" | "already_connected" | "timeout"
createRoom(nickname, (ack) => { ... });        // apps/client/src/socket/actions.ts
joinRoom(nickname, roomId, (ack) => { ... });  // apps/client/src/socket/actions.ts
rejoinRoom(roomId, memberId, (ack) => { ... }); // apps/client/src/socket/actions.ts

// Fire-and-forget actions (no ack, no timeout)
startGame();
nextRound();
submitSolve(time);
updateSettings(settings);
playAgain();
leaveRoom();
```

A successful create/join ack only records identity and room binding; the
session is persisted and navigation to `/room` happens in
`socket/useSocketBridge.ts` when the first `room_state` snapshot arrives.

## State Management

All client state is managed via **Zustand** store in `useGameStore.ts`.

### Store Structure

```typescript
interface GameState {
  // User identity
  nickname: string;
  hostNickname: string;
  
  // Room info
  roomId: string;
  members: string[];
  settings: RoomSettings;
  
  // Game state
  stage: "lobby" | "timer" | "leaderboard" | "results";
  currentRound: number;
  scrambles: string[];
  leaderboard: LeaderboardEntry[];
  
  // Error handling
  homeError: string | null;
  
  // Actions
  actions: { setNickname, setRoomId, addMember, ... };
}
```

### Derived Hooks

| Hook | Returns |
|------|---------|
| `useNickname()` | Current user's nickname |
| `useIsHost()` | Boolean - is current user the host? |
| `useRoomId()` | Current room ID |
| `useMembers()` | Array of member nicknames |
| `useGameState()` | Current stage (`lobby`/`timer`/`leaderboard`/`results`) |
| `useScrambles()` | All scrambles for the game |
| `useCurrentScramble()` | Scramble for current round |
| `useLeaderboard()` | Current leaderboard entries |
| `useSettings()` | Room settings |
| `useCurrentRound()` | Current round number |

### State Flow

1. **Home** → User enters nickname, creates or joins room
2. **Lobby** → See members, host adjusts settings, start game
3. **Timer** → Solve with scramble displayed, submit time
4. **Leaderboard** → See round results, host advances or game ends
5. **Results** → Final standings with all scrambles
