import { AppError, type Message } from "@chat/contracts";
import { describe, expect, it, vi } from "vitest";
import { MockTransport } from "./mock";

const fast = () => new MockTransport({ delay: () => 0, botDelay: () => 30 });

async function setup() {
  const transport = fast();
  const [me, rooms] = await Promise.all([transport.getMe(), transport.listRooms()]);
  const direct = rooms.find(
    (room) => room.kind === "direct" && room.members.every((m) => !m.isBot),
  );
  const botRoom = rooms.find((room) => room.members.some((member) => member.isBot));
  if (!direct || !botRoom) throw new Error("seed is missing rooms");
  return { transport, me, rooms, direct, botRoom };
}

describe("MockTransport", () => {
  it("lists the seeded rooms with last message and unread numbers", async () => {
    const { rooms } = await setup();
    expect(rooms).toHaveLength(4);
    for (const room of rooms) {
      expect(room.lastMessage?.createdAt).toBe(room.lastMessageAt);
      expect(room.unreadCount).toBeGreaterThanOrEqual(0);
    }
  });

  it("pages history before a timestamp and flags more", async () => {
    const { transport, direct } = await setup();
    const page = await transport.getHistory(direct.id, { limit: 2 });
    expect(page.messages).toHaveLength(2);
    expect(page.hasMore).toBe(true);
    const oldest = page.messages[0]?.createdAt ?? "";
    const older = await transport.getHistory(direct.id, { before: oldest, limit: 5 });
    expect(older.hasMore).toBe(false);
    expect(older.messages.every((m) => Date.parse(m.createdAt) < Date.parse(oldest))).toBe(true);
  });

  it("stores a message, stamps it after the last one and emits message:new", async () => {
    const { transport, direct } = await setup();
    const onMessage = vi.fn();
    transport.subscribe({ onMessage });
    const clientMsgId = crypto.randomUUID();
    const ack = await transport.sendMessage({ roomId: direct.id, text: "  hi  ", clientMsgId });
    expect(Date.parse(ack.createdAt)).toBeGreaterThan(
      direct.lastMessageAt === null ? 0 : Date.parse(direct.lastMessageAt),
    );
    expect(onMessage).toHaveBeenCalledOnce();
    expect((onMessage.mock.calls[0]?.[0] as Message).text).toBe("hi");
  });

  it("returns the stored message for a repeated clientMsgId", async () => {
    const { transport, direct } = await setup();
    const clientMsgId = crypto.randomUUID();
    const first = await transport.sendMessage({ roomId: direct.id, text: "once", clientMsgId });
    const second = await transport.sendMessage({ roomId: direct.id, text: "once", clientMsgId });
    expect(second).toEqual(first);
    const history = await transport.getHistory(direct.id, { limit: 50 });
    expect(history.messages.filter((m) => m.clientMsgId === clientMsgId)).toHaveLength(1);
  });

  it("rejects empty and oversize text with VALIDATION", async () => {
    const { transport, direct } = await setup();
    for (const text of ["   ", "x".repeat(4001)]) {
      await expect(
        transport.sendMessage({ roomId: direct.id, text, clientMsgId: crypto.randomUUID() }),
      ).rejects.toMatchObject({ code: "VALIDATION" });
    }
  });

  it("rejects an unknown room with NOT_FOUND", async () => {
    const { transport } = await setup();
    await expect(
      transport.sendMessage({
        roomId: crypto.randomUUID(),
        text: "x",
        clientMsgId: crypto.randomUUID(),
      }),
    ).rejects.toBeInstanceOf(AppError);
  });

  it("fails every call with INTERNAL while failures are on, and recovers", async () => {
    const { transport } = await setup();
    transport.setFailing(true);
    await expect(transport.listRooms()).rejects.toMatchObject({ code: "INTERNAL" });
    transport.setFailing(false);
    await expect(transport.listRooms()).resolves.toHaveLength(4);
  });

  it("throws a network error and reports status while offline", async () => {
    const transport = fast();
    const onConnection = vi.fn();
    transport.subscribe({ onConnection });
    transport.setOnline(false);
    expect(onConnection.mock.calls.map((call) => call[0])).toEqual(["online", "offline"]);
    await expect(transport.listRooms()).rejects.not.toBeInstanceOf(AppError);
  });

  it("answers in the bot room after typing, never elsewhere", async () => {
    const { transport, botRoom, direct } = await setup();
    const onMessage = vi.fn();
    const onTyping = vi.fn();
    transport.subscribe({ onMessage, onTyping });
    await transport.sendMessage({
      roomId: direct.id,
      text: "hello",
      clientMsgId: crypto.randomUUID(),
    });
    await transport.sendMessage({
      roomId: botRoom.id,
      text: "hello",
      clientMsgId: crypto.randomUUID(),
    });
    await vi.waitFor(() => expect(onMessage).toHaveBeenCalledTimes(3));
    const bot = botRoom.members.find((member) => member.isBot);
    expect(onTyping).toHaveBeenCalledWith({ roomId: botRoom.id, userId: bot?.id });
    const last = onMessage.mock.calls.at(-1)?.[0] as Message;
    expect(last.roomId).toBe(botRoom.id);
    expect(last.senderId).toBe(bot?.id);
  });

  it("returns the existing direct room, creates a group, and validates", async () => {
    const { transport, direct, me } = await setup();
    const users = await transport.listUsers();
    const other = direct.members.find((member) => member.id !== me.id);
    const again = await transport.createRoom({ memberIds: [other?.id ?? ""] });
    expect(again).toMatchObject({ created: false, room: { id: direct.id } });
    const group = await transport.createRoom({
      memberIds: users.slice(0, 2).map((u) => u.id),
      title: "Trip",
    });
    expect(group.created).toBe(true);
    expect(group.room).toMatchObject({ kind: "group", title: "Trip" });
    expect(group.room.members).toHaveLength(3);
    await expect(transport.createRoom({ memberIds: [] })).rejects.toMatchObject({
      code: "VALIDATION",
    });
  });

  it("only moves the read mark forward", async () => {
    const { transport, direct } = await setup();
    await transport.markRead(direct.id, direct.lastMessageAt ?? new Date(0).toISOString());
    await transport.markRead(direct.id, new Date(0).toISOString());
    const rooms = await transport.listRooms();
    const room = rooms.find((candidate) => candidate.id === direct.id);
    expect(room?.lastReadAt).toBe(direct.lastMessageAt);
    expect(room?.unreadCount).toBe(0);
  });
});
