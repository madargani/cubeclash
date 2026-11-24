# Design

## Context

See `proposal.md` — Why. The client currently:

- Creates one socket.io connection as a module side effect in `src/socket.ts` (`io(SOCKET_URL)`), so it opens at module evaluation and survives client-side navigation.
- Emits through `useSocketActions`, which only wraps `socket.emit` in `useCallback`.
- Registers listeners in `useRoomSync`, which also owns rejoin-on-connect and navigation.
- Tracks "this client holds a room binding" in a mutable module variable (`src/lib/roomBinding.ts`).
- Recovers after reload by reading `sessionStorage` (`src/lib/roomSession.ts`) and emitting `rejoin_room` when the `connect` event fires.

The server broadcasts complete `room_state` snapshots after every mutation, so inbound events are already store-shaped: they need no map/merge logic, only dispatch.

## Goals / Non-Goals

**Goals:**

- Make connection ownership explicit and independent of React and routes.
- Put all socket-derived client state, including room binding, in the zustand store.
- Register every server event in one place, with typed cleanup.
- Bound ack-based requests so the UI cannot wait forever.
- Keep behavior identical for successful flows and for connection lifetime.

**Non-Goals:**

- Changing the server, event names, payload types, or snapshot strategy.
- Introducing a socket provider, lazy connection, or per-route connections.
- Offline queueing, optimistic updates, or automatic retry of failed requests.
- Adding a client test framework; verification is build/lint plus manual scenarios.

## Decisions

### D1. Keep the connection as a module singleton

The socket stays created once at module evaluation in `socket/client.ts`; React never owns `connect`/`disconnect`.

- Rationale: it already matches the desired lifetime (one connection per page load, reused across route changes), and it keeps reload recovery deterministic (new page load = new connection + rejoin).
- Alternatives: a context provider that creates the socket in a `useRef`. Rejected because it adds indirection without changing lifetime, and StrictMode makes effect-owned connections churn.

### D2. Move `roomBound` into the zustand store, read imperatively in callbacks

`roomBound` becomes `roomBound: boolean` plus a setter in the game store. Call sites (`useHomeActions`, `Results`, the bridge) call the store action instead of the module function.

Critical detail: the `connect` listener must not read `roomBound` through a selector captured in the effect closure. It reads `useGameStore.getState().roomBound`, so the check is current without putting `roomBound` in the effect dependency array (which would re-register listeners on every bind/unbind).

- Rationale: one home for client state; removes a hidden cross-module mutable flag; avoids stale closures.
- Alternatives: keep the module flag; or read a selected value and include it in deps. Rejected for hidden coupling and listener churn respectively.

### D3. One `useSocketBridge`, plus a generic `useSocketEvent`

`useSocketBridge` lives in `src/socket/`, is called once from `AppShell`, and registers `room_state`, `connect`, and `disconnect`. It owns rejoin bootstrap and room-bound transitions. `useSocketEvent` is a small typed `on`/`off` helper that the bridge (and any future feature-local subscription) uses.

- Rationale: every server event in this app feeds the same store, so one bridge is simpler than N feature hooks and guarantees every listener has cleanup. The generic helper prevents hand-written `on`/`off` pairs drifting apart.
- Alternatives: keep `useRoomSync` and add more listeners ad hoc. Rejected for scattered registration and inconsistent cleanup.
- The bridge must stay under `BrowserRouter` because rejoin success navigates.

### D4. Actions become plain module functions

`src/socket/actions.ts` exports plain functions (no hook). UI orchestration that depends on React (navigation, store writes after an ack) stays in hooks such as `useHomeActions`.

- Rationale: `socket.emit` has no render coupling; plain functions are callable from listeners and tests. Hook wrappers added ceremony with no benefit.
- Alternatives: keep `useSocketActions`. Rejected as a misnomer once actions move out of the hook layer.

### D5. Ack timeouts use `socket.timeout` wrapped in a promise; never auto-retry

`create_room`, `join_room`, and `rejoin_room` go through an `emitWithAck` helper built on `socket.timeout(ACK_TIMEOUT)`. On timeout the promise resolves to the existing `SocketCallbackResponse` error shape (e.g. `{ status: "error", message: "Request timed out" }`).

- Rationale: preserves the existing response contract, gives callers a bounded wait, and keeps the retry decision explicit.
- A timeout means "outcome unknown", so the client must not re-emit `create_room` (duplicate rooms). Callers surface the error; the next `room_state` snapshot or a reconnect reconciles state.
- Fire-and-forget events are unchanged; there is no ack to bound.
- Alternatives: `Promise`-based API with thrown errors, or `socket.io` middleware. Rejected because existing callers already branch on `status`, and thrown errors would ripple through UI code.

### D6. Mount-time connection check with a StrictMode-safe rejoin guard

On mount, the bridge calls its rejoin routine if `socket.connected` is already true, in addition to handling the `connect` event. An in-flight ref prevents a double `rejoin_room` emit when StrictMode double-invokes effects in development.

- Rationale: `connect` only fires on transitions; a connection completed before listener attachment would otherwise skip rejoin. The ref keeps the retry-free requirement intact.
- Alternatives: rely on network timing (fragile), or move connection creation after mount (changes lifetime semantics).

### D7. File layout: group by domain under `src/socket/`

```
src/socket/
  client.ts          # io() singleton
  actions.ts         # plain emit functions + emitWithAck
  useSocketEvent.ts  # typed subscription helper
  useSocketBridge.ts # all inbound wiring, mounted in AppShell
```

`src/lib/roomSession.ts` remains; `src/lib/roomBinding.ts` is deleted. React-specific orchestration stays in `src/hooks/`.

- Rationale: the layer contains both React and non-React code; grouping by domain states that clearly. Keeps the `hooks/` tree for actual hooks.
- Alternatives: keep everything in `hooks/room/`. Rejected because actions are not hooks.

## Risks / Trade-offs

- [Duplicate rejoin in StrictMode] → in-flight ref plus the `roomBound` guard; verify in dev.
- [Stale closure on `roomBound`] → read via `useGameStore.getState()` in the connect handler; keep it out of effect deps.
- [Listener churn] → stable zustand actions and `useCallback`-wrapped handlers; verify registration happens once per mount.
- [Late ack arrives after timeout] → the wrapper ignores it; the error stands. Confirmed by the spec scenarios.
- [Timeout on `create_room` with unknown outcome] → surface error, do not retry; a later snapshot/reload reconciles. Documented in the UI error path.
- [Buffered emits during a disconnect] → socket.io queues outbound events; unchanged behavior. Fire-and-forget actions may still be delivered after reconnect, which is existing behavior and out of scope.
- [No automated tests] → rely on typecheck/build/lint plus the manual scenario list in `tasks.md`.

## Migration Plan

Land in two independently verifiable phases, both client-only:

1. `roomBound` migration (store + consumers, delete `roomBinding.ts`). Rollback: restore the module flag.
2. Socket layer move/rename, bridge, and ack timeouts. Rollback: revert the client commit; the server is unaffected.

The second phase can be further split as move/rename → bridge → timeouts so a behavioral regression is easy to isolate. No data migration or deployment coordination is needed.
