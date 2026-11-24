// Tracks whether this client currently holds a live room binding. Set after a
// successful create/join/rejoin ack, cleared on socket disconnect (design D4).
export let roomBound = false;

export function markRoomBound() {
  roomBound = true;
}

export function markRoomUnbound() {
  roomBound = false;
}
