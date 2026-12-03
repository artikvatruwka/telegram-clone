import type { Ack, Message, MessageSendAck, Room, RoomSyncAck } from "@chat/contracts";
import { EPOCH_ISO } from "@chat/contracts";
import { messagesRepo, roomsRepo } from "@chat/db";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  keys,
  next,
  otherKeys,
  pause,
  record,
  request,
  startHarness,
  type Harness,
} from "./test/harness";

let h: Harness;

afterEach(async () => {
  await h.stop();
});

const send = (roomId: string, text = "hello", clientMsgId: string = randomUUID()) => ({
  roomId,
  text,
  clientMsgId,
});

function failure(ack: Ack<unknown>) {
  if (ack.ok) throw new Error("expected an error ack");
  return ack.error;
}

describe("connecting", () => {
  it("answers /healthz", async () => {
    h = await startHarness();
    const response = await fetch(`${h.url}/healthz`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("refuses a connection without a token, with a junk token, and with a token signed by another key", async () => {
    h = await startHarness();
    for (const options of [
      { token: null },
      { token: "junk" },
      { privateKey: otherKeys.privateKey },
    ]) {
      const socket = await h.open(h.users.alice.id, options);
      const error = await next<Error>(socket, "connect_error");
      expect(error.message).toBe("UNAUTHENTICATED");
    }
  });

  it("refuses an expired token", async () => {
    h = await startHarness();
    const socket = await h.open(h.users.alice.id, { now: Date.now() - 16 * 60_000 });
    expect((await next<Error>(socket, "connect_error")).message).toBe("UNAUTHENTICATED");
  });

  it("refuses a browser origin that is not the web app", async () => {
    h = await startHarness();
    const socket = await h.open(h.users.alice.id, { origin: "https://evil.example" });
    await next(socket, "connect_error");
    expect(socket.connected).toBe(false);
  });

  it("says auth:expired and disconnects when the token runs out", async () => {
    h = await startHarness();
    const socket = await h.client(h.users.alice.id, { now: Date.now() - (15 * 60_000 - 2500) });
    const expired = next(socket, "auth:expired");
    const closed = next(socket, "disconnect");
    await expired;
    await closed;
    expect(socket.connected).toBe(false);
  });
});

describe("message:send", () => {
  it("stores the message, acks it with its timestamp and tells every member, the sender included", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bob);
    const [alice, bob] = [await h.client(h.users.alice.id), await h.client(h.users.bob.id)];
    const toBob = next<Message>(bob, "message:new");
    const toAlice = next<Message>(alice, "message:new");

    const ack = await request<Ack<MessageSendAck>>(
      alice,
      "message:send",
      send(room.id, "  hi bob  "),
    );

    expect(ack).toMatchObject({
      ok: true,
      data: { clientMsgId: expect.any(String), createdAt: expect.any(String) },
    });
    const [a, b] = [await toAlice, await toBob];
    expect(a).toEqual(b);
    expect(b).toMatchObject({
      roomId: room.id,
      senderId: h.users.alice.id,
      text: "hi bob",
    });
    if (ack.ok) expect(b.createdAt).toBe(ack.data.createdAt);
    const stored = await messagesRepo.listHistory(h.db, room.id, h.users.alice.id, { limit: 10 });
    expect(stored.messages).toHaveLength(1);
  });

  it("returns the same message for a repeated clientMsgId and broadcasts it once", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bob);
    const [alice, bob] = [await h.client(h.users.alice.id), await h.client(h.users.bob.id)];
    const seen = record(bob, "message:new");
    const clientMsgId = randomUUID();

    const first = await request<Ack<MessageSendAck>>(
      alice,
      "message:send",
      send(room.id, "once", clientMsgId),
    );
    const second = await request<Ack<MessageSendAck>>(
      alice,
      "message:send",
      send(room.id, "once", clientMsgId),
    );
    await pause(100);

    expect(second).toEqual(first);
    expect(seen).toHaveLength(1);
    const stored = await messagesRepo.listHistory(h.db, room.id, h.users.alice.id, { limit: 10 });
    expect(stored.messages).toHaveLength(1);
  });

  it("gives distinct increasing timestamps when two people write at the same time", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bob);
    const [alice, bob] = [await h.client(h.users.alice.id), await h.client(h.users.bob.id)];
    const acks = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        request<Ack<MessageSendAck>>(i % 2 ? alice : bob, "message:send", send(room.id, `m${i}`)),
      ),
    );
    const stamps = acks
      .map((ack) => (ack.ok ? Date.parse(ack.data.createdAt) : -1))
      .sort((x, y) => x - y);
    expect(new Set(stamps).size).toBe(20);
    expect(stamps.at(0)).toBeLessThan(stamps.at(-1) ?? 0);
  });

  it("refuses a non-member with FORBIDDEN and tells nobody", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bob);
    const [bob, carol] = [await h.client(h.users.bob.id), await h.client(h.users.carol.id)];
    const seen = record(bob, "message:new");

    const ack = await request<Ack<MessageSendAck>>(carol, "message:send", send(room.id));
    await pause(100);

    expect(failure(ack).code).toBe("FORBIDDEN");
    expect(seen).toHaveLength(0);
    const stored = await messagesRepo.listHistory(h.db, room.id, h.users.alice.id, { limit: 10 });
    expect(stored.messages).toHaveLength(0);
  });

  it("refuses empty and oversize text with VALIDATION and the field", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bob);
    const alice = await h.client(h.users.alice.id);

    const empty = failure(
      await request<Ack<unknown>>(alice, "message:send", send(room.id, "  \n ")),
    );
    const long = failure(
      await request<Ack<unknown>>(alice, "message:send", send(room.id, "x".repeat(4001))),
    );

    expect(empty).toMatchObject({ code: "VALIDATION", fields: { text: "required" } });
    expect(long).toMatchObject({ code: "VALIDATION", fields: { text: "too_long" } });
  });

  it("refuses malformed payloads, and survives events sent without an ack", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bob);
    const alice = await h.client(h.users.alice.id);
    for (const payload of [
      null,
      "text",
      {},
      { roomId: "not-a-uuid", text: "x", clientMsgId: "x" },
    ]) {
      expect(failure(await request<Ack<unknown>>(alice, "message:send", payload)).code).toBe(
        "VALIDATION",
      );
    }
    alice.emit("message:send", send(room.id));
    alice.emit("message:send", null);
    const ack = await request<Ack<MessageSendAck>>(
      alice,
      "message:send",
      send(room.id, "still alive"),
    );
    expect(ack.ok).toBe(true);
  });
});

describe("rate limits", () => {
  it("answers RATE_LIMITED after the per-minute send limit", async () => {
    h = await startHarness({ sendLimitPerMinute: 3 });
    const room = await h.direct(h.users.alice, h.users.bob);
    const [alice, bob] = [await h.client(h.users.alice.id), await h.client(h.users.bob.id)];
    const results: Array<Ack<unknown>> = [];
    for (let i = 0; i < 4; i++) {
      results.push(await request(alice, "message:send", send(room.id, `m${i}`)));
    }
    expect(results.map((r) => r.ok)).toEqual([true, true, true, false]);
    expect(failure(results[3] as Ack<unknown>).code).toBe("RATE_LIMITED");
    expect((await request<Ack<unknown>>(bob, "message:send", send(room.id))).ok).toBe(true);
  });
});

describe("room:sync", () => {
  it("returns what was missed during a gap, in order", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bob);
    const alice = await h.client(h.users.alice.id);
    const bob = await h.client(h.users.bob.id);
    const seen = await request<Ack<MessageSendAck>>(
      alice,
      "message:send",
      send(room.id, "seen by bob"),
    );
    const seenAt = seen.ok ? seen.data.createdAt : EPOCH_ISO;
    bob.close();
    for (const text of ["one", "two", "three"]) {
      await request(alice, "message:send", send(room.id, text));
    }

    const back = await h.client(h.users.bob.id);
    const ack = await request<Ack<RoomSyncAck>>(back, "room:sync", {
      rooms: [{ roomId: room.id, lastMessageAt: seenAt }],
    });

    expect(ack.ok && ack.data.rooms).toHaveLength(1);
    const [page] = ack.ok ? ack.data.rooms : [];
    expect(page?.messages.map((m) => m.text)).toEqual(["one", "two", "three"]);
    expect(page?.hasMore).toBe(false);
  });

  it("returns at most 200 messages per room and says there are more", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bob);
    for (let i = 0; i < 205; i++) {
      await messagesRepo.send(h.db, {
        roomId: room.id,
        senderId: h.users.alice.id,
        clientMsgId: randomUUID(),
        text: `m${i}`,
      });
    }
    const bob = await h.client(h.users.bob.id);
    const first = await request<Ack<RoomSyncAck>>(bob, "room:sync", {
      rooms: [{ roomId: room.id, lastMessageAt: EPOCH_ISO }],
    });
    const page = first.ok ? first.data.rooms[0] : undefined;
    expect(page?.messages).toHaveLength(200);
    expect(page?.hasMore).toBe(true);
    const second = await request<Ack<RoomSyncAck>>(bob, "room:sync", {
      rooms: [{ roomId: room.id, lastMessageAt: page?.messages.at(-1)?.createdAt ?? EPOCH_ISO }],
    });
    const rest = second.ok ? second.data.rooms[0] : undefined;
    expect(rest?.messages).toHaveLength(5);
    expect(rest?.hasMore).toBe(false);
  });

  it("leaves out rooms the user is not in", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bob);
    await messagesRepo.send(h.db, {
      roomId: room.id,
      senderId: h.users.alice.id,
      clientMsgId: randomUUID(),
      text: "private",
    });
    const carol = await h.client(h.users.carol.id);
    const ack = await request<Ack<RoomSyncAck>>(carol, "room:sync", {
      rooms: [{ roomId: room.id, lastMessageAt: EPOCH_ISO }],
    });
    expect(ack).toEqual({ ok: true, data: { rooms: [] } });
  });
});

describe("typing", () => {
  it("reaches the other members only", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bob);
    const [alice, bob, carol] = [
      await h.client(h.users.alice.id),
      await h.client(h.users.bob.id),
      await h.client(h.users.carol.id),
    ];
    const [toAlice, toCarol] = [record(alice, "typing"), record(carol, "typing")];
    const toBob = next(bob, "typing");
    alice.emit("typing", { roomId: room.id });
    expect(await toBob).toEqual({ roomId: room.id, userId: h.users.alice.id });
    await pause(150);
    expect(toAlice).toHaveLength(0);
    expect(toCarol).toHaveLength(0);
  });

  it("is ignored from someone who is not in the room", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bob);
    const [bob, carol] = [await h.client(h.users.bob.id), await h.client(h.users.carol.id)];
    const seen = record(bob, "typing");
    carol.emit("typing", { roomId: room.id });
    await pause(200);
    expect(seen).toHaveLength(0);
  });
});

describe("bot", () => {
  it("shows typing and then replies in the bot room, once, and never to itself", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bot);
    const alice = await h.client(h.users.alice.id);
    const typing = next(alice, "typing");
    const replies = record(alice, "message:new");

    await request(alice, "message:send", send(room.id, "hello bot"));

    expect(await typing).toEqual({ roomId: room.id, userId: h.users.bot.id });
    await pause(300);
    const messages = replies as Message[];
    expect(messages.map((m) => m.senderId)).toEqual([h.users.alice.id, h.users.bot.id]);
    const [trigger, reply] = messages;
    expect(
      trigger && reply ? Date.parse(reply.createdAt) > Date.parse(trigger.createdAt) : false,
    ).toBe(true);
    const stored = await messagesRepo.listHistory(h.db, room.id, h.users.alice.id, { limit: 10 });
    expect(stored.messages).toHaveLength(2);
  });

  it("stays quiet in rooms without the bot", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bob);
    const alice = await h.client(h.users.alice.id);
    await request(alice, "message:send", send(room.id));
    await pause(250);
    const stored = await messagesRepo.listHistory(h.db, room.id, h.users.alice.id, { limit: 10 });
    expect(stored.messages).toHaveLength(1);
  });
});

describe("room:added", () => {
  it("pushes a new room to every member, joins their sockets, and live messages reach them", async () => {
    h = await startHarness();
    const [alice, bob, carol] = [
      await h.client(h.users.alice.id),
      await h.client(h.users.bob.id),
      await h.client(h.users.carol.id),
    ];
    const added = [
      next<Room>(alice, "room:added"),
      next<Room>(bob, "room:added"),
      next<Room>(carol, "room:added"),
    ];

    const { room } = await roomsRepo.createRoom(
      h.db,
      h.users.alice.id,
      [h.users.bob.id, h.users.carol.id],
      "Trip",
    );

    for (const received of await Promise.all(added)) {
      expect(received).toMatchObject({ id: room.id, kind: "group", title: "Trip" });
      expect(received.members).toHaveLength(3);
    }
    const toCarol = next<Message>(carol, "message:new");
    await request(alice, "message:send", send(room.id, "welcome"));
    expect((await toCarol).text).toBe("welcome");
  });

  it("does not push the room to people who are not in it", async () => {
    h = await startHarness();
    const [alice, carol] = [await h.client(h.users.alice.id), await h.client(h.users.carol.id)];
    const seen = record(carol, "room:added");
    const toAlice = next(alice, "room:added");
    await h.direct(h.users.alice, h.users.bob);
    await toAlice;
    await pause(150);
    expect(seen).toHaveLength(0);
  });
});

describe("rooms at connect", () => {
  it("joins the rooms the user already has, so live messages arrive without any call", async () => {
    h = await startHarness();
    const room = await h.direct(h.users.alice, h.users.bob);
    const bob = await h.client(h.users.bob.id);
    const incoming = next<Message>(bob, "message:new");
    await messagesRepo.send(h.db, {
      roomId: room.id,
      senderId: h.users.alice.id,
      clientMsgId: randomUUID(),
      text: "x",
    });
    const alice = await h.client(h.users.alice.id);
    await request(alice, "message:send", send(room.id, "live"));
    expect((await incoming).text).toBe("live");
    expect(keys.publicKey).toContain("PUBLIC KEY");
  });
});
