import { useEffect } from "react";
import type { ServerToClientEvents } from "@cubeclash/types";
import { socket } from "./client";

/**
 * Server → client events plus the connection lifecycle reserved events.
 * Kept in one place so both snapshot listeners and connect/disconnect
 * handlers are typed.
 */
export type SocketEventMap = ServerToClientEvents & {
  connect: () => void;
  disconnect: (reason: string) => void;
};

/**
 * Subscribes to a socket event for the lifetime of the component.
 *
 * The cleanup removes the same handler reference that was registered, so a
 * re-render or unmount can never leave a dangling listener behind.
 */
export function useSocketEvent<K extends keyof SocketEventMap>(
  event: K,
  handler: SocketEventMap[K],
) {
  useEffect(() => {
    socket.on(event as never, handler as never);

    return () => {
      socket.off(event as never, handler as never);
    };
  }, [event, handler]);
}
