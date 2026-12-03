import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

function id() {
  return uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`);
}
function createdAt() {
  return timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
}

export const roomKind = pgEnum("room_kind", ["direct", "group"]);

export const users = pgTable("users", {
  id: id(),
  username: text("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash"),
  isBot: boolean("is_bot").notNull().default(false),
  createdAt: createdAt(),
});

export const rooms = pgTable(
  "rooms",
  {
    id: id(),
    kind: roomKind("kind").notNull(),
    title: text("title"),
    directPairKey: text("direct_pair_key"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("rooms_direct_pair_key_uq")
      .on(t.directPairKey)
      .where(sql`${t.kind} = 'direct'`),
  ],
);

export const roomMembers = pgTable(
  "room_members",
  {
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    isFavourite: boolean("is_favourite").notNull().default(false),
    lastReadAt: timestamp("last_read_at", { withTimezone: true }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.roomId, t.userId] }),
    index("room_members_user_idx").on(t.userId),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id),
    clientMsgId: uuid("client_msg_id").notNull(),
    text: text("text").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("messages_room_created_uq").on(t.roomId, t.createdAt),
    unique("messages_sender_client_msg_uq").on(t.senderId, t.clientMsgId),
    index("messages_room_created_idx").on(t.roomId, t.createdAt.desc()),
  ],
);

const MAX_STORED_TEXT = 4000;

export const insertUser = createInsertSchema(users, {
  username: (s) => s.regex(/^[a-z0-9_]{3,32}$/),
  displayName: (s) => s.min(1).max(64),
});
export const insertRoom = createInsertSchema(rooms, { title: (s) => s.min(1).max(100) });
export const insertMessage = createInsertSchema(messages, {
  text: (s) => s.min(1).max(MAX_STORED_TEXT),
});
