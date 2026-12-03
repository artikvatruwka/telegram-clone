import {
  AppError,
  byLastActivity,
  directPairKey,
  ErrorCode,
  type Message,
  type Room,
} from "@chat/contracts";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { DbOrTx } from "../client";
import { first, toMessage, toUser } from "../mappers";
import { insertRoom, messages, roomMembers, rooms, users } from "../schema";

type RoomFilter = {
  userId?: string;
  roomId?: string;
};

async function loadRooms(
  db: DbOrTx,
  filter: RoomFilter,
): Promise<Array<{ userId: string; room: Room }>> {
  const unreadCount = sql<number>`
    (
        select count(*)::int
        from ${messages}
        where ${messages.roomId} = ${roomMembers.roomId}
          and ${messages.createdAt} > coalesce(${roomMembers.lastReadAt}, timestamptz 'epoch')
      )
  `;

  const mine = await db
    .select({
      userId: roomMembers.userId,
      room: rooms,
      isFavourite: roomMembers.isFavourite,
      lastReadAt: roomMembers.lastReadAt,
      unreadCount,
    })
    .from(roomMembers)
    .innerJoin(rooms, eq(rooms.id, roomMembers.roomId))
    .where(
      and(
        filter.userId === undefined ? undefined : eq(roomMembers.userId, filter.userId),
        filter.roomId === undefined ? undefined : eq(rooms.id, filter.roomId),
      ),
    );
  if (mine.length === 0) return [];
  const ids = [...new Set(mine.map((row) => row.room.id))];

  const memberRows = await db
    .select({ roomId: roomMembers.roomId, user: users })
    .from(roomMembers)
    .innerJoin(users, eq(users.id, roomMembers.userId))
    .where(inArray(roomMembers.roomId, ids))
    .orderBy(asc(users.displayName));

  const lastRows = await db
    .select({ message: messages })
    .from(messages)
    .innerJoin(
      rooms,
      and(eq(rooms.id, messages.roomId), eq(messages.createdAt, rooms.lastMessageAt)),
    )
    .where(inArray(messages.roomId, ids));
  const lastByRoom = new Map<string, Message>(
    lastRows.map((row) => [row.message.roomId, toMessage(row.message)]),
  );

  return mine.map(({ userId, room, isFavourite, lastReadAt, unreadCount: unread }) => ({
    userId,
    room: {
      id: room.id,
      kind: room.kind,
      title: room.title,
      members: memberRows.filter((m) => m.roomId === room.id).map((m) => toUser(m.user)),
      lastMessageAt: room.lastMessageAt?.toISOString() ?? null,
      lastReadAt: lastReadAt?.toISOString() ?? null,
      unreadCount: unread,
      isFavourite,
      lastMessage: lastByRoom.get(room.id) ?? null,
      createdAt: room.createdAt.toISOString(),
    },
  }));
}

export async function listForUser(db: DbOrTx, userId: string): Promise<Room[]> {
  const rows = await loadRooms(db, { userId });
  return rows.map((row) => row.room).sort(byLastActivity);
}

export async function getForUser(db: DbOrTx, roomId: string, userId: string): Promise<Room | null> {
  const [row] = await loadRooms(db, { userId, roomId });
  return row?.room ?? null;
}

export function listForRoomMembers(
  db: DbOrTx,
  roomId: string,
): Promise<Array<{ userId: string; room: Room }>> {
  return loadRooms(db, { roomId });
}

export function memberRow(roomId: string, userId: string) {
  return and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId));
}

export async function isMember(db: DbOrTx, roomId: string, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ userId: roomMembers.userId })
    .from(roomMembers)
    .where(memberRow(roomId, userId))
    .limit(1);
  return row !== undefined;
}

export async function assertMember(db: DbOrTx, roomId: string, userId: string): Promise<void> {
  if (!(await isMember(db, roomId, userId))) throw new AppError(ErrorCode.FORBIDDEN);
}

export async function listMemberIds(db: DbOrTx, roomId: string): Promise<string[]> {
  const rows = await db
    .select({ userId: roomMembers.userId })
    .from(roomMembers)
    .where(eq(roomMembers.roomId, roomId));
  return rows.map((row) => row.userId);
}

export const ROOM_ADDED_CHANNEL = "room_added";

export async function listRoomIdsOfUser(db: DbOrTx, userId: string): Promise<string[]> {
  const rows = await db
    .select({ roomId: roomMembers.roomId })
    .from(roomMembers)
    .where(eq(roomMembers.userId, userId));
  return rows.map((row) => row.roomId);
}

export async function createRoom(
  db: DbOrTx,
  creatorId: string,
  memberIds: string[],
  title?: string,
): Promise<{ room: Room; created: boolean }> {
  const others = [...new Set(memberIds)].filter((id) => id !== creatorId);
  if (others.length === 0) throw new AppError(ErrorCode.VALIDATION, { memberIds: "required" });
  const found = await db.select({ id: users.id }).from(users).where(inArray(users.id, others));
  if (found.length !== others.length) throw new AppError(ErrorCode.NOT_FOUND);

  const isDirect = others.length === 1;
  const other = others[0];
  const pairKey = isDirect && other !== undefined ? directPairKey(creatorId, other) : null;

  const { id, created } = await db.transaction(async (tx) => {
    const values = insertRoom.parse({
      kind: isDirect ? "direct" : "group",
      title: isDirect ? null : (title ?? null),
      directPairKey: pairKey,
      createdBy: creatorId,
    });
    const [row] = await tx
      .insert(rooms)
      .values(values)
      .onConflictDoNothing({ target: rooms.directPairKey, where: sql`${rooms.kind} = 'direct'` })
      .returning({ id: rooms.id });
    if (!row) {
      const existing = first(
        await tx
          .select({ id: rooms.id })
          .from(rooms)
          .where(and(eq(rooms.kind, "direct"), eq(rooms.directPairKey, pairKey ?? ""))),
      );
      return { id: existing.id, created: false };
    }
    await tx
      .insert(roomMembers)
      .values([creatorId, ...others].map((userId) => ({ roomId: row.id, userId })));
    await tx.execute(sql`select pg_notify(${ROOM_ADDED_CHANNEL}, ${row.id})`);
    return { id: row.id, created: true };
  });

  const room = await getForUser(db, id, creatorId);
  if (!room) throw new Error("room not visible to its creator");
  return { room, created };
}

export async function markRead(
  db: DbOrTx,
  roomId: string,
  userId: string,
  readAt: Date,
): Promise<void> {
  await assertMember(db, roomId, userId);
  await db
    .update(roomMembers)
    .set({
      lastReadAt: sql`
        GREATEST(
                COALESCE(${roomMembers.lastReadAt}, TIMESTAMPTZ 'epoch'),
                LEAST(${readAt.toISOString()}::timestamptz, COALESCE((SELECT last_message_at FROM rooms WHERE id = ${roomId}), TIMESTAMPTZ 'epoch'))
              )
      `,
    })
    .where(memberRow(roomId, userId));
}

export async function setFavourite(
  db: DbOrTx,
  roomId: string,
  userId: string,
  isFavourite: boolean,
): Promise<void> {
  await assertMember(db, roomId, userId);
  await db.update(roomMembers).set({ isFavourite }).where(memberRow(roomId, userId));
}
