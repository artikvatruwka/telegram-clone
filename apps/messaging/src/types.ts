import type { ClientToServerEvents, ServerToClientEvents } from "@chat/contracts";
import type { Server, Socket } from "socket.io";

type SocketData = { userId: string; expiresAt: number; roomIds: string[] };

export type MessagingServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

export type MessagingSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;
