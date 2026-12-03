import { AppError, ErrorCode } from "@chat/contracts";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { messagesRepo, roomsRepo, usersRepo } from "./index";
import { setupTestDb } from "./test/setup";

const t = setupTestDb();
const { db } = t;

beforeEach(t.reset);
afterAll(t.close);

async function pair() {
  const [a, b] = [await t.makeUser("alice"), await t.makeUser("bob")];
  const { room } = await roomsRepo.createRoom(db, a.id, [b.id]);
  return { a, b, room };
}

describe("createRoom", () => {
  it("one member gives a direct room, and the same pair gets the same room either way round", async () => {
    const { a, b, room } = await pair();
    const again = await roomsRepo.createRoom(db, b.id, [a.id]);
    expect(room.kind).toBe("direct");
    expect(again.created).toBe(false);
    expect(again.room.id).toBe(room.id);
  });

  it("creates only one direct room under concurrent calls", async () => {
    const [a, b] = [await t.makeUser("alice"), await t.makeUser("bob")];
    const results = await Promise.all(
      Array.from({ length: 8 }, () => roomsRepo.createRoom(db, a.id, [b.id])),
    );
    expect(new Set(results.map((r) => r.room.id)).size).toBe(1);
    expect(results.filter((r) => r.created)).toHaveLength(1);
  });

  it("two or more members give a new group", async () => {
    const [a, b, c] = [
      await t.makeUser("alice"),
      await t.makeUser("bob"),
      await t.makeUser("carol"),
    ];
    const first = await roomsRepo.createRoom(db, a.id, [b.id, c.id], "Trip");
    const second = await roomsRepo.createRoom(db, a.id, [b.id, c.id], "Trip");
    expect(first.room).toMatchObject({ kind: "group", title: "Trip" });
    expect(first.room.members.map((m) => m.username).sort()).toEqual(["alice", "bob", "carol"]);
    expect(second.created).toBe(true);
    expect(second.room.id).not.toBe(first.room.id);
  });

  it("tells listeners about a new room once, and not when the direct room already exists", async () => {
    const [a, b] = [await t.makeUser("alice"), await t.makeUser("bob")];
    const received: string[] = [];
    const listener = await t.listen(roomsRepo.ROOM_ADDED_CHANNEL, (id) => received.push(id));
    const first = await roomsRepo.createRoom(db, a.id, [b.id]);
    await roomsRepo.createRoom(db, b.id, [a.id]);
    await vi.waitFor(() => expect(received).toEqual([first.room.id]));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(received).toHaveLength(1);
    await listener.unlisten();
  });

  it("lists the member ids of a room", async () => {
    const { a, b, room } = await pair();
    expect((await roomsRepo.listMemberIds(db, room.id)).sort()).toEqual([a.id, b.id].sort());
    expect(await roomsRepo.listMemberIds(db, "0198a3b4-7c5d-7a11-8b2e-4f6a9c1d2e3f")).toEqual([]);
  });

  it("loads one room for every member in a single call", async () => {
    const { a, b, room } = await pair();
    const rows = await roomsRepo.listForRoomMembers(db, room.id);
    expect(rows.map((row) => row.userId).sort()).toEqual([a.id, b.id].sort());
    for (const { room: loaded } of rows) {
      expect(loaded.id).toBe(room.id);
      expect(loaded.members.map((member) => member.id).sort()).toEqual([a.id, b.id].sort());
    }
  });

  it("rejects unknown users and empty member lists with typed errors", async () => {
    const a = await t.makeUser("alice");
    await expect(
      roomsRepo.createRoom(db, a.id, ["0198a3b4-7c5d-7a11-8b2e-4f6a9c1d2e3f"]),
    ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });
    await expect(roomsRepo.createRoom(db, a.id, [a.id])).rejects.toBeInstanceOf(AppError);
  });
});

describe("messages.send", () => {
  it("stamps messages with distinct increasing timestamps under concurrent sends", async () => {
    const { a, b, room } = await pair();
    const results = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        messagesRepo.send(db, {
          roomId: room.id,
          senderId: i % 2 ? a.id : b.id,
          ...t.msg(`m${i}`),
        }),
      ),
    );
    const stamps = results.map((r) => Date.parse(r.message.createdAt)).sort((x, y) => x - y);
    expect(new Set(stamps).size).toBe(25);
    expect(stamps.at(0)).toBeLessThan(stamps.at(-1) ?? 0);
  });

  it("stores a repeated clientMsgId once, even when sent concurrently", async () => {
    const { a, room } = await pair();
    const same = t.msg("once");
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        messagesRepo.send(db, { roomId: room.id, senderId: a.id, ...same }),
      ),
    );
    expect(results.filter((r) => !r.deduped)).toHaveLength(1);
    expect(new Set(results.map((r) => r.message.id)).size).toBe(1);
    expect(
      (await messagesRepo.listHistory(db, room.id, a.id, { limit: 10 })).messages,
    ).toHaveLength(1);
  });

  it("refuses to reuse a clientMsgId in another room", async () => {
    const { a, room } = await pair();
    const c = await t.makeUser("carol");
    const other = await roomsRepo.createRoom(db, a.id, [c.id]);
    const same = t.msg();
    await messagesRepo.send(db, { roomId: room.id, senderId: a.id, ...same });
    await expect(
      messagesRepo.send(db, { roomId: other.room.id, senderId: a.id, ...same }),
    ).rejects.toMatchObject({ code: ErrorCode.CONFLICT });
  });

  it("refuses non-members for send, history and sync", async () => {
    const { room } = await pair();
    const c = await t.makeUser("carol");
    const forbidden = { code: ErrorCode.FORBIDDEN };
    await expect(
      messagesRepo.send(db, { roomId: room.id, senderId: c.id, ...t.msg() }),
    ).rejects.toMatchObject(forbidden);
    await expect(messagesRepo.listHistory(db, room.id, c.id, { limit: 5 })).rejects.toMatchObject(
      forbidden,
    );
    await expect(messagesRepo.listAfter(db, room.id, c.id, new Date(0))).rejects.toMatchObject(
      forbidden,
    );
  });
});

describe("history and sync", () => {
  async function roomWith(count: number) {
    const { a, room } = await pair();
    const messages = [];
    for (let i = 1; i <= count; i += 1) {
      messages.push(
        (await messagesRepo.send(db, { roomId: room.id, senderId: a.id, ...t.msg(`m${i}`) }))
          .message,
      );
    }
    return { a, room, messages };
  }

  it("pages backwards by createdAt cursor, each page ascending", async () => {
    const { a, room } = await roomWith(12);
    const p1 = await messagesRepo.listHistory(db, room.id, a.id, { limit: 5 });
    expect(p1.messages.map((m) => m.text)).toEqual(["m8", "m9", "m10", "m11", "m12"]);
    expect(p1.hasMore).toBe(true);
    const p2 = await messagesRepo.listHistory(db, room.id, a.id, {
      before: new Date(p1.messages[0]?.createdAt ?? 0),
      limit: 5,
    });
    expect(p2.messages.map((m) => m.text)).toEqual(["m3", "m4", "m5", "m6", "m7"]);
    const p3 = await messagesRepo.listHistory(db, room.id, a.id, {
      before: new Date(p2.messages[0]?.createdAt ?? 0),
      limit: 5,
    });
    expect(p3.messages.map((m) => m.text)).toEqual(["m1", "m2"]);
    expect(p3.hasMore).toBe(false);
  });

  it("returns what a client missed after a gap, with a hasMore flag", async () => {
    const { a, room, messages } = await roomWith(10);
    const gap = await messagesRepo.listAfter(
      db,
      room.id,
      a.id,
      new Date(messages[6]?.createdAt ?? 0),
    );
    expect(gap.messages.map((m) => m.text)).toEqual(["m8", "m9", "m10"]);
    expect(gap.hasMore).toBe(false);
    const limited = await messagesRepo.listAfter(db, room.id, a.id, new Date(0), 4);
    expect(limited.messages.map((m) => m.text)).toEqual(["m1", "m2", "m3", "m4"]);
    expect(limited.hasMore).toBe(true);
  });

  it("syncs many rooms in one call and leaves out rooms the user cannot see", async () => {
    const [a, b, c] = [
      await t.makeUser("alice"),
      await t.makeUser("bob"),
      await t.makeUser("carol"),
    ];
    const direct = (await roomsRepo.createRoom(db, a.id, [b.id])).room;
    const group = (await roomsRepo.createRoom(db, a.id, [b.id, c.id], "Trip")).room;
    for (const [roomId, text] of [
      [direct.id, "direct-1"],
      [group.id, "group-1"],
      [group.id, "group-2"],
    ] as const) {
      await messagesRepo.send(db, { roomId, senderId: a.id, ...t.msg(text) });
    }

    const forBob = await messagesRepo.listAfterMany(db, b.id, [
      { roomId: direct.id, lastMessageAt: new Date(0) },
      { roomId: group.id, lastMessageAt: new Date(0) },
    ]);
    expect(forBob.map((page) => page.roomId)).toEqual([direct.id, group.id]);
    expect(forBob[0]?.messages.map((message) => message.text)).toEqual(["direct-1"]);
    expect(forBob[1]?.messages.map((message) => message.text)).toEqual(["group-1", "group-2"]);

    const forCarol = await messagesRepo.listAfterMany(db, c.id, [
      { roomId: direct.id, lastMessageAt: new Date(0) },
      { roomId: group.id, lastMessageAt: new Date(0) },
    ]);
    expect(forCarol.map((page) => page.roomId)).toEqual([group.id]);
    expect(forCarol[0]?.messages.map((message) => message.text)).toEqual(["group-1", "group-2"]);
  });

  it("applies the per-room limit independently across rooms", async () => {
    const [a, b] = [await t.makeUser("alice"), await t.makeUser("bob")];
    const c = await t.makeUser("carol");
    const first = (await roomsRepo.createRoom(db, a.id, [b.id])).room;
    const second = (await roomsRepo.createRoom(db, a.id, [b.id, c.id], "G")).room;
    for (const roomId of [first.id, second.id]) {
      for (const text of ["one", "two"]) {
        await messagesRepo.send(db, { roomId, senderId: a.id, ...t.msg(text) });
      }
    }

    const pages = await messagesRepo.listAfterMany(
      db,
      b.id,
      [first.id, second.id].map((roomId) => ({ roomId, lastMessageAt: new Date(0) })),
      1,
    );
    expect(pages.map((page) => page.messages.map((message) => message.text))).toEqual([
      ["one"],
      ["one"],
    ]);
    expect(pages.map((page) => page.hasMore)).toEqual([true, true]);

    const upToDate = await messagesRepo.listAfterMany(db, b.id, [
      { roomId: first.id, lastMessageAt: new Date("2999-01-01T00:00:00.000Z") },
    ]);
    expect(upToDate).toEqual([{ roomId: first.id, messages: [], hasMore: false }]);
  });
});

describe("rooms for a user", () => {
  it("sending marks the room read for the sender only", async () => {
    const { a, b, room } = await pair();
    const readOf = async (id: string) => (await roomsRepo.getForUser(db, room.id, id))?.lastReadAt;
    const first = await messagesRepo.send(db, { roomId: room.id, senderId: a.id, ...t.msg() });
    const second = await messagesRepo.send(db, { roomId: room.id, senderId: a.id, ...t.msg() });
    expect(await readOf(a.id)).toBe(second.message.createdAt);
    expect(await readOf(b.id)).toBeNull();
    const third = await messagesRepo.send(db, { roomId: room.id, senderId: b.id, ...t.msg() });
    expect(await readOf(b.id)).toBe(third.message.createdAt);
    expect(await readOf(a.id)).toBe(second.message.createdAt);
    expect(first.message.createdAt < second.message.createdAt).toBe(true);
  });

  it("markRead never goes back and never passes the last message", async () => {
    const { a, b, room } = await pair();
    const sent = [];
    for (let i = 0; i < 4; i += 1) {
      sent.push(
        (await messagesRepo.send(db, { roomId: room.id, senderId: a.id, ...t.msg() })).message,
      );
    }
    const readOf = async () => (await roomsRepo.getForUser(db, room.id, b.id))?.lastReadAt;
    await roomsRepo.markRead(db, room.id, b.id, new Date(sent[2]?.createdAt ?? 0));
    expect(await readOf()).toBe(sent[2]?.createdAt);
    await roomsRepo.markRead(db, room.id, b.id, new Date(sent[0]?.createdAt ?? 0));
    expect(await readOf()).toBe(sent[2]?.createdAt);
    await roomsRepo.markRead(db, room.id, b.id, new Date("2099-01-01T00:00:00.000Z"));
    expect(await readOf()).toBe(sent[3]?.createdAt);
  });

  it("counts unread messages after the read timestamp", async () => {
    const { a, b, room } = await pair();
    const sent = [];
    for (let i = 0; i < 3; i += 1) {
      sent.push(
        (await messagesRepo.send(db, { roomId: room.id, senderId: a.id, ...t.msg() })).message,
      );
    }
    expect((await roomsRepo.getForUser(db, room.id, b.id))?.unreadCount).toBe(3);
    await roomsRepo.markRead(db, room.id, b.id, new Date(sent[0]?.createdAt ?? 0));
    expect((await roomsRepo.getForUser(db, room.id, b.id))?.unreadCount).toBe(2);
    expect((await roomsRepo.getForUser(db, room.id, a.id))?.unreadCount).toBe(0);
  });

  it("lists rooms with last message, newest activity first", async () => {
    const { a, b, room } = await pair();
    const c = await t.makeUser("carol");
    const other = await roomsRepo.createRoom(db, a.id, [c.id]);
    await messagesRepo.send(db, { roomId: room.id, senderId: b.id, ...t.msg("older") });
    await new Promise((resolve) => setTimeout(resolve, 2));
    await messagesRepo.send(db, { roomId: other.room.id, senderId: c.id, ...t.msg("newer") });
    expect((await roomsRepo.listForUser(db, a.id)).map((r) => r.lastMessage?.text)).toEqual([
      "newer",
      "older",
    ]);
    expect(await roomsRepo.listForUser(db, (await t.makeUser("dave")).id)).toEqual([]);
  });

  it("hides rooms from non-members", async () => {
    const { room } = await pair();
    const c = await t.makeUser("carol");
    expect(await roomsRepo.getForUser(db, room.id, c.id)).toBeNull();
    expect(await roomsRepo.isMember(db, room.id, c.id)).toBe(false);
  });

  it("toggles favourite per user", async () => {
    const { a, b, room } = await pair();
    await roomsRepo.setFavourite(db, room.id, a.id, true);
    expect((await roomsRepo.getForUser(db, room.id, a.id))?.isFavourite).toBe(true);
    expect((await roomsRepo.getForUser(db, room.id, b.id))?.isFavourite).toBe(false);
  });
});

describe("users", () => {
  it("rejects invalid usernames before touching the database", async () => {
    await expect(
      usersRepo.create(db, { username: "Bad Name!", displayName: "x" }),
    ).rejects.toThrow();
  });

  it("lists people to chat with, without self and bots", async () => {
    const a = await t.makeUser("alice");
    await t.makeUser("bob");
    await usersRepo.create(db, { username: "bot", displayName: "Bot", isBot: true });
    expect((await usersRepo.listOthers(db, a.id)).map((u) => u.username)).toEqual(["bob"]);
  });
});
