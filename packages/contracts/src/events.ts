import { z } from "zod";
import type { ApiErrorBody } from "./error";
import { messageSchema, messageText, roomSchema, type Message } from "./schemas";

type EventDef = { description: string; payload?: z.ZodType; ack?: z.ZodType };

export const events = {
  clientToServer: {
    "message:send": {
      description:
        "Send a message. Idempotent per (sender, clientMsgId): a repeat returns the stored message. Errors: VALIDATION, FORBIDDEN, RATE_LIMITED.",
      payload: z.object({ roomId: z.uuid(), text: messageText, clientMsgId: z.uuid() }),
      ack: z.object({
        clientMsgId: z.uuid(),
        id: z.uuid(),
        createdAt: z.iso.datetime(),
      }),
    },
    "room:sync": {
      description:
        "After a reconnect, send the createdAt timestamp of the last message seen per room (use the epoch when none). Returns missed messages in createdAt order, at most 200 per room; hasMore means ask again.",
      payload: z.object({
        rooms: z.array(z.object({ roomId: z.uuid(), lastMessageAt: z.iso.datetime() })).max(200),
      }),
      ack: z.object({
        rooms: z.array(
          z.object({ roomId: z.uuid(), messages: z.array(messageSchema), hasMore: z.boolean() }),
        ),
      }),
    },
    typing: {
      description: "Typing signal. Not stored. Broadcast to the other members of the room.",
      payload: z.object({ roomId: z.uuid() }),
    },
  },
  serverToClient: {
    "message:new": {
      description: "A message was stored in a room of the user, including the user's own.",
      payload: messageSchema,
    },
    typing: {
      description: "Another member is typing.",
      payload: z.object({ roomId: z.uuid(), userId: z.uuid() }),
    },
    "room:added": {
      description: "The user was added to a new room. The socket has already joined it.",
      payload: roomSchema,
    },
    "auth:expired": {
      description:
        "The 15-minute socket token has expired. Fetch a new token from /api/socket-token and reconnect.",
    },
  },
} as const satisfies Record<"clientToServer" | "serverToClient", Record<string, EventDef>>;

export type Ack<T> = { ok: true; data: T } | { ok: false; error: ApiErrorBody };

type Handlers<Defs extends Record<string, EventDef>, Side extends "in" | "out"> = {
  [K in keyof Defs]: Defs[K] extends {
    payload: infer P extends z.ZodType;
    ack: infer A extends z.ZodType;
  }
    ? (payload: z.input<P>, ack: (result: Ack<z.output<A>>) => void) => void
    : Defs[K] extends { payload: infer P extends z.ZodType }
      ? (payload: Side extends "in" ? z.input<P> : z.output<P>) => void
      : () => void;
};

export type ClientToServerEvents = Handlers<typeof events.clientToServer, "in">;
export type ServerToClientEvents = Handlers<typeof events.serverToClient, "out">;

export type MessageSendAck = z.output<(typeof events.clientToServer)["message:send"]["ack"]>;
export type RoomSyncAck = z.output<(typeof events.clientToServer)["room:sync"]["ack"]>;

export function toSendAck(m: Message): MessageSendAck {
  return {
    clientMsgId: m.clientMsgId,
    id: m.id,
    createdAt: m.createdAt,
  };
}
