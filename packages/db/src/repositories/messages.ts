import { AppError, ErrorCode, type Message } from "@chat/contracts";
import { and, asc, desc, eq, gt, inArray, lt, lte, or, sql } from "drizzle-orm";
import type { DbOrTx } from "../client";
import { first, toMessage } from "../mappers";
import { insertMessage, messages, roomMembers, rooms } from "../schema";
import { assertMember, memberRow } from "./rooms";

function toPage(rows: Array<typeof messages.$inferSelect>, limit: number) {
  return {
    messages: rows.slice(0, limit).map(toMessage),
    hasMore: rows.length > limit,
  };
}

export type SendInput = {
  roomId: string;
  senderId: string;
  clientMsgId: string;
  text: string;
};

export async function send(
  db: DbOrTx,
  input: SendInput,
): Promise<{ message: Message; deduped: boolean }> {
  return db.transaction(async (tx) => {
    await assertMember(tx, input.roomId, input.senderId);
    await tx.select({ id: rooms.id }).from(rooms).where(eq(rooms.id, input.roomId)).for("update");

    const [existing] = await tx
      .select()
      .from(messages)
      .where(
        and(eq(messages.senderId, input.senderId), eq(messages.clientMsgId, input.clientMsgId)),
      )
      .limit(1);
    if (existing) {
      if (existing.roomId !== input.roomId) throw new AppError(ErrorCode.CONFLICT);
      return { message: toMessage(existing), deduped: true };
    }

    // A millisecond step keeps the ISO timestamps clients receive strictly increasing per room,
    // so createdAt works as a lossless cursor even though Postgres stores microseconds.
    const { createdAt } = first(
      await tx
        .update(rooms)
        .set({
          lastMessageAt: sql`date_trunc('millisecond', GREATEST(clock_timestamp(), COALESCE(${rooms.lastMessageAt}, TIMESTAMPTZ 'epoch') + INTERVAL '1 millisecond'))`,
        })
        .where(eq(rooms.id, input.roomId))
        .returning({ createdAt: rooms.lastMessageAt }),
    );
    if (createdAt === null) throw new Error("room timestamp missing after send");
    const values = insertMessage.parse({
      roomId: input.roomId,
      senderId: input.senderId,
      clientMsgId: input.clientMsgId,
      text: input.text,
      createdAt,
    });
    const message = toMessage(first(await tx.insert(messages).values(values).returning()));
    await tx
      .update(roomMembers)
      .set({ lastReadAt: createdAt })
      .where(memberRow(input.roomId, input.senderId));
    return { message, deduped: false };
  });
}

export async function listHistory(
  db: DbOrTx,
  roomId: string,
  userId: string,
  options: { before?: Date | undefined; limit: number },
): Promise<{ messages: Message[]; hasMore: boolean }> {
  await assertMember(db, roomId, userId);
  const rows = await db
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.roomId, roomId),
        options.before === undefined ? undefined : lt(messages.createdAt, options.before),
      ),
    )
    .orderBy(desc(messages.createdAt))
    .limit(options.limit + 1);
  const page = toPage(rows, options.limit);
  return { ...page, messages: page.messages.toReversed() };
}

export async function listAfter(
  db: DbOrTx,
  roomId: string,
  userId: string,
  after: Date,
  limit = 200,
): Promise<{ messages: Message[]; hasMore: boolean }> {
  await assertMember(db, roomId, userId);
  const rows = await db
    .select()
    .from(messages)
    .where(and(eq(messages.roomId, roomId), gt(messages.createdAt, after)))
    .orderBy(asc(messages.createdAt))
    .limit(limit + 1);
  return toPage(rows, limit);
}

export type SyncRequest = { roomId: string; lastMessageAt: Date };

/**
 * Fetches the messages missed in many rooms in two queries, instead of two per room.
 * Rooms the user cannot see are left out, matching `listAfter`'s FORBIDDEN behaviour.
 */
export async function listAfterMany(
  db: DbOrTx,
  userId: string,
  requests: SyncRequest[],
  limit = 200,
): Promise<Array<{ roomId: string; messages: Message[]; hasMore: boolean }>> {
  const roomIds = [...new Set(requests.map((request) => request.roomId))];
  if (roomIds.length === 0) return [];

  const memberships = await db
    .select({ roomId: roomMembers.roomId })
    .from(roomMembers)
    .where(and(eq(roomMembers.userId, userId), inArray(roomMembers.roomId, roomIds)));
  const allowed = new Set(memberships.map((membership) => membership.roomId));
  const cursors = new Map<string, Date>();
  for (const { roomId, lastMessageAt } of requests) {
    if (!allowed.has(roomId)) continue;
    const current = cursors.get(roomId);
    if (current === undefined || lastMessageAt < current) cursors.set(roomId, lastMessageAt);
  }
  if (cursors.size === 0) return [];

  const conditions = [...cursors].map(([roomId, after]) =>
    and(eq(messages.roomId, roomId), gt(messages.createdAt, after)),
  );
  const ranked = db.$with("ranked_messages").as(
    db
      .select({
        id: messages.id,
        roomId: messages.roomId,
        senderId: messages.senderId,
        clientMsgId: messages.clientMsgId,
        text: messages.text,
        createdAt: messages.createdAt,
        rank: sql<number>`
          row_number() over (
                    partition by ${messages.roomId}
                    order by ${messages.createdAt} asc
                  )
        `.as("rank"),
      })
      .from(messages)
      .where(or(...conditions)),
  );
  const rows = await db
    .with(ranked)
    .select()
    .from(ranked)
    .where(lte(ranked.rank, limit + 1))
    .orderBy(asc(ranked.roomId), asc(ranked.createdAt));

  const byRoom = new Map<string, Message[]>();
  for (const row of rows) {
    const list = byRoom.get(row.roomId) ?? [];
    list.push(toMessage(row));
    byRoom.set(row.roomId, list);
  }
  return [...cursors.keys()].map((roomId) => {
    const page = byRoom.get(roomId) ?? [];
    return { roomId, messages: page.slice(0, limit), hasMore: page.length > limit };
  });
}
