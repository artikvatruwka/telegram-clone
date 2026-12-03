import type { Message, User } from "@chat/contracts";
import type { messages, users } from "./schema";

export function first<T>(rows: T[]): T {
  const row = rows[0];
  if (row === undefined) throw new Error("expected a row, got none");
  return row;
}

export function toUser(u: typeof users.$inferSelect): User {
  return { id: u.id, username: u.username, displayName: u.displayName, isBot: u.isBot };
}

export function toMessage(m: typeof messages.$inferSelect): Message {
  return {
    id: m.id,
    roomId: m.roomId,
    senderId: m.senderId,
    clientMsgId: m.clientMsgId,
    text: m.text,
    createdAt: m.createdAt.toISOString(),
  };
}
