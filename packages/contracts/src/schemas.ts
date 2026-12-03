import { z } from "zod";

export const MESSAGE_MAX_LENGTH = 4000;

const CONTROL_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g;

function cleanText(input: string): string {
  return input.normalize("NFC").replaceAll(CONTROL_CHARS, "").trim();
}

export const messageText = z
  .string()
  .max(MESSAGE_MAX_LENGTH * 4)
  .transform(cleanText)
  .pipe(z.string().min(1).max(MESSAGE_MAX_LENGTH));

export const userSchema = z
  .object({ id: z.uuid(), username: z.string(), displayName: z.string(), isBot: z.boolean() })
  .meta({ id: "User" });

export const EPOCH_ISO = new Date(0).toISOString();

export const messageSchema = z
  .object({
    id: z.uuid(),
    roomId: z.uuid(),
    senderId: z.uuid(),
    clientMsgId: z.uuid(),
    text: z.string().min(1).max(MESSAGE_MAX_LENGTH),
    createdAt: z.iso.datetime().describe("Per room, increasing, unique: the ordering cursor"),
  })
  .meta({ id: "Message" });

export const roomSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(["direct", "group"]),
    title: z.string().nullable(),
    members: z.array(userSchema),
    lastMessageAt: z.iso.datetime().nullable().describe("Timestamp of the newest message"),
    lastReadAt: z.iso.datetime().nullable().describe("Timestamp the user has read up to"),
    unreadCount: z.number().int().nonnegative(),
    isFavourite: z.boolean(),
    lastMessage: messageSchema.nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: "Room" });

export type User = z.infer<typeof userSchema>;
export type Message = z.infer<typeof messageSchema>;
export type Room = z.infer<typeof roomSchema>;

export function directPairKey(a: string, b: string) {
  return [a, b].sort().join(":");
}

function activity(r: Room) {
  return r.lastMessage?.createdAt ?? r.createdAt;
}

export function byLastActivity(a: Room, b: Room) {
  return activity(b).localeCompare(activity(a));
}

const HISTORY_MAX_LIMIT = 50;
const GROUP_MAX_MEMBERS = 50;

export const createRoomRequest = z
  .object({
    memberIds: z
      .array(z.uuid())
      .min(1)
      .max(GROUP_MAX_MEMBERS - 1),
    title: z.string().trim().min(1).max(100).optional(),
  })
  .describe("One member creates (or returns) a direct room. Two or more create a group.");

export const createRoomResponse = z.object({ room: roomSchema, created: z.boolean() });

export const roomIdParams = z.object({ id: z.uuid().describe("Room id") });

export const historyQuery = z.object({
  before: z.iso.datetime().optional().describe("Return messages created before this timestamp"),
  limit: z.coerce.number().int().min(1).max(HISTORY_MAX_LIMIT).default(30),
});

export const historyResponse = z.object({
  messages: z.array(messageSchema).describe("Ascending by createdAt"),
  hasMore: z.boolean(),
});

export const listRoomsResponse = z.object({ rooms: z.array(roomSchema) });
export const listUsersResponse = z.object({ users: z.array(userSchema) });
export const markReadRequest = z.object({ readAt: z.iso.datetime() });
export const setFavouriteRequest = z.object({ isFavourite: z.boolean() });
export const socketTokenResponse = z.object({ token: z.string(), expiresAt: z.iso.datetime() });

export type CreateRoomRequest = z.infer<typeof createRoomRequest>;
export type CreateRoomResponse = z.infer<typeof createRoomResponse>;
export type HistoryResponse = z.infer<typeof historyResponse>;
