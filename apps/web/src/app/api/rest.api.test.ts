import { messagesRepo, roomsRepo, usersRepo } from "@chat/db";
import { TEST_DATABASE_URL, setupTestDb } from "@chat/db/test";
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.stubEnv("DATABASE_URL", TEST_DATABASE_URL);
vi.stubEnv("JWT_PRIVATE_KEY", "unused");

const auth = vi.fn();
vi.mock("../../auth/options", () => ({ auth: () => auth() }));

const rooms = await import("./rooms/route");
const history = await import("./rooms/[id]/messages/route");
const read = await import("./rooms/[id]/read/route");
const favourite = await import("./rooms/[id]/favourite/route");
const users = await import("./users/route");
const me = await import("./me/route");

const t = setupTestDb();
const { db } = t;

type Person = { id: string };
let alice: Person;
let bob: Person;
let carol: Person;

const signIn = (person: Person | null) =>
  auth.mockResolvedValue(person ? { user: { id: person.id } } : null);

const json = (body: unknown, headers: Record<string, string> = {}) => ({
  method: "POST",
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});
const url = (path: string) => `http://localhost:3000${path}`;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const errorOf = async (response: Response) =>
  ((await response.json()) as { error: { code: string; fields?: Record<string, string> } }).error;

async function say(room: string, sender: Person, text: string) {
  return messagesRepo.send(db, {
    roomId: room,
    senderId: sender.id,
    clientMsgId: randomUUID(),
    text,
  });
}

beforeEach(async () => {
  await t.reset();
  [alice, bob, carol] = [
    await t.makeUser("alice"),
    await t.makeUser("bob"),
    await t.makeUser("carol"),
  ];
  await usersRepo.create(db, { username: "bot", displayName: "Chat Bot", isBot: true });
  signIn(alice);
});

afterAll(t.close);

describe("every route", () => {
  it("answers 401 with the error body when nobody is signed in", async () => {
    signIn(null);
    const calls = [
      rooms.GET(new Request(url("/api/rooms")), undefined),
      rooms.POST(new Request(url("/api/rooms"), json({ memberIds: [bob.id] })), undefined),
      users.GET(new Request(url("/api/users")), undefined),
      history.GET(new Request(url(`/api/rooms/${randomUUID()}/messages`)), ctx(randomUUID())),
      read.POST(
        new Request(url("/x"), json({ readAt: "2026-12-03T10:00:00.000Z" })),
        ctx(randomUUID()),
      ),
    ];
    for (const response of await Promise.all(calls)) {
      expect(response.status).toBe(401);
      expect((await errorOf(response)).code).toBe("UNAUTHENTICATED");
    }
  });
});

describe("GET /api/rooms", () => {
  it("lists only my rooms with members, last message and unread numbers", async () => {
    const { room: withBob } = await roomsRepo.createRoom(db, alice.id, [bob.id]);
    await roomsRepo.createRoom(db, bob.id, [carol.id]);
    await say(withBob.id, bob, "first");
    const second = await say(withBob.id, bob, "second");

    const response = await rooms.GET(new Request(url("/api/rooms")), undefined);
    const body = (await response.json()) as { rooms: Array<Record<string, unknown>> };

    expect(response.status).toBe(200);
    expect(body.rooms).toHaveLength(1);
    expect(body.rooms[0]).toMatchObject({
      id: withBob.id,
      kind: "direct",
      lastMessageAt: second.message.createdAt,
      lastReadAt: null,
      unreadCount: 2,
      lastMessage: { text: "second", createdAt: second.message.createdAt },
    });
    expect((body.rooms[0]?.members as unknown[]).length).toBe(2);
  });
});

describe("POST /api/rooms", () => {
  it("creates a direct room (201), then returns the same room (200) from either side", async () => {
    const first = await rooms.POST(
      new Request(url("/api/rooms"), json({ memberIds: [bob.id] })),
      undefined,
    );
    const created = (await first.json()) as { room: { id: string }; created: boolean };
    expect(first.status).toBe(201);
    expect(created.created).toBe(true);

    const second = await rooms.POST(
      new Request(url("/api/rooms"), json({ memberIds: [bob.id] })),
      undefined,
    );
    expect(second.status).toBe(200);
    expect(((await second.json()) as { room: { id: string } }).room.id).toBe(created.room.id);

    signIn(bob);
    const fromBob = await rooms.POST(
      new Request(url("/api/rooms"), json({ memberIds: [alice.id] })),
      undefined,
    );
    expect(fromBob.status).toBe(200);
    expect(((await fromBob.json()) as { room: { id: string } }).room.id).toBe(created.room.id);
  });

  it("creates a group with a title for two or more people", async () => {
    const response = await rooms.POST(
      new Request(url("/api/rooms"), json({ memberIds: [bob.id, carol.id], title: "Trip" })),
      undefined,
    );
    const body = (await response.json()) as {
      room: { kind: string; title: string; members: unknown[] };
    };
    expect(response.status).toBe(201);
    expect(body.room).toMatchObject({ kind: "group", title: "Trip" });
    expect(body.room.members).toHaveLength(3);
  });

  it("answers NOT_FOUND for an unknown member", async () => {
    const response = await rooms.POST(
      new Request(url("/api/rooms"), json({ memberIds: [randomUUID()] })),
      undefined,
    );
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("NOT_FOUND");
  });

  it("answers VALIDATION with the field for bad bodies, including broken JSON", async () => {
    const bad: unknown[] = [
      {},
      { memberIds: [] },
      { memberIds: ["nope"] },
      { memberIds: [bob.id], title: "x".repeat(101) },
      { memberIds: [alice.id] },
    ];
    for (const body of bad) {
      const response = await rooms.POST(new Request(url("/api/rooms"), json(body)), undefined);
      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("VALIDATION");
    }
    const withFields = await rooms.POST(
      new Request(url("/api/rooms"), json({ memberIds: [] })),
      undefined,
    );
    expect((await errorOf(withFields)).fields).toHaveProperty("memberIds");
    const broken = await rooms.POST(
      new Request(url("/api/rooms"), { method: "POST", body: "{nope" }),
      undefined,
    );
    expect(broken.status).toBe(400);
  });
});

describe("GET /api/rooms/:id/messages", () => {
  async function seeded(count: number) {
    const { room } = await roomsRepo.createRoom(db, alice.id, [bob.id]);
    const messages = [];
    for (let i = 1; i <= count; i++) {
      messages.push((await say(room.id, i % 2 ? alice : bob, `m${i}`)).message);
    }
    return { room, messages };
  }
  const page = async (roomId: string, query: string) => {
    const response = await history.GET(
      new Request(url(`/api/rooms/${roomId}/messages${query}`)),
      ctx(roomId),
    );
    return {
      response,
      body: (await response.clone().json()) as {
        messages: Array<{ text: string; createdAt: string }>;
        hasMore: boolean;
      },
    };
  };

  it("pages backwards by createdAt, each page in ascending order", async () => {
    const { room } = await seeded(7);
    const first = await page(room.id, "?limit=3");
    expect(first.body.messages.map((m) => m.text)).toEqual(["m5", "m6", "m7"]);
    expect(first.body.hasMore).toBe(true);
    const cursor = first.body.messages[0]?.createdAt ?? "";
    const second = await page(room.id, `?limit=3&before=${encodeURIComponent(cursor)}`);
    expect(second.body.messages.map((m) => m.text)).toEqual(["m2", "m3", "m4"]);
    expect(second.body.hasMore).toBe(true);
    const last = await page(
      room.id,
      `?limit=3&before=${encodeURIComponent(second.body.messages[0]?.createdAt ?? "")}`,
    );
    expect(last.body.messages.map((m) => m.text)).toEqual(["m1"]);
    expect(last.body.hasMore).toBe(false);
  });

  it("uses 30 as the default page size", async () => {
    const { room } = await seeded(32);
    const { body } = await page(room.id, "");
    expect(body.messages).toHaveLength(30);
    expect(body.hasMore).toBe(true);
  });

  it("answers VALIDATION for a bad limit, cursor or room id", async () => {
    const { room } = await seeded(1);
    for (const query of ["?limit=0", "?limit=51", "?limit=abc", "?before=nope", "?before="]) {
      const { response } = await page(room.id, query);
      expect(response.status).toBe(400);
    }
    const response = await history.GET(new Request(url("/api/rooms/nope/messages")), ctx("nope"));
    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("VALIDATION");
  });

  it("answers FORBIDDEN to a non-member and for a room that does not exist", async () => {
    const { room } = await seeded(2);
    signIn(carol);
    expect((await page(room.id, "")).response.status).toBe(403);
    const unknown = randomUUID();
    expect((await page(unknown, "")).response.status).toBe(403);
  });
});

describe("POST /api/rooms/:id/read", () => {
  it("marks the room read and the unread count drops to zero", async () => {
    const { room } = await roomsRepo.createRoom(db, alice.id, [bob.id]);
    await say(room.id, bob, "one");
    const two = await say(room.id, bob, "two");

    const response = await read.POST(
      new Request(url("/x"), json({ readAt: two.message.createdAt })),
      ctx(room.id),
    );
    expect(response.status).toBe(204);

    const list = (await (await rooms.GET(new Request(url("/api/rooms")), undefined)).json()) as {
      rooms: Array<{ lastReadAt: string | null; unreadCount: number }>;
    };
    expect(list.rooms[0]).toMatchObject({
      lastReadAt: two.message.createdAt,
      unreadCount: 0,
    });
  });

  it("never moves backwards and never past the last message", async () => {
    const { room } = await roomsRepo.createRoom(db, alice.id, [bob.id]);
    const one = await say(room.id, bob, "one");
    const two = await say(room.id, bob, "two");
    await read.POST(new Request(url("/x"), json({ readAt: one.message.createdAt })), ctx(room.id));
    expect((await roomsRepo.getForUser(db, room.id, alice.id))?.lastReadAt).toBe(
      one.message.createdAt,
    );
    await read.POST(
      new Request(url("/x"), json({ readAt: "1970-01-01T00:00:00.000Z" })),
      ctx(room.id),
    );
    expect((await roomsRepo.getForUser(db, room.id, alice.id))?.lastReadAt).toBe(
      one.message.createdAt,
    );
    await read.POST(
      new Request(url("/x"), json({ readAt: "2099-01-01T00:00:00.000Z" })),
      ctx(room.id),
    );
    expect((await roomsRepo.getForUser(db, room.id, alice.id))?.lastReadAt).toBe(
      two.message.createdAt,
    );
  });

  it("answers FORBIDDEN to a non-member and VALIDATION to a bad body", async () => {
    const { room } = await roomsRepo.createRoom(db, alice.id, [bob.id]);
    signIn(carol);
    expect(
      (
        await read.POST(
          new Request(url("/x"), json({ readAt: "2026-12-03T10:00:00.000Z" })),
          ctx(room.id),
        )
      ).status,
    ).toBe(403);
    signIn(alice);
    for (const body of [{}, { readAt: "not-a-date" }, { readAt: 1 }]) {
      expect((await read.POST(new Request(url("/x"), json(body)), ctx(room.id))).status).toBe(400);
    }
  });
});

describe("POST /api/rooms/:id/favourite", () => {
  const isFavourite = async (roomId: string, user: Person) =>
    (await roomsRepo.getForUser(db, roomId, user.id))?.isFavourite;

  it("sets and clears the flag for me only", async () => {
    const { room } = await roomsRepo.createRoom(db, alice.id, [bob.id]);
    const on = await favourite.POST(
      new Request(url("/x"), json({ isFavourite: true })),
      ctx(room.id),
    );
    expect(on.status).toBe(204);
    expect(await isFavourite(room.id, alice)).toBe(true);
    expect(await isFavourite(room.id, bob)).toBe(false);
    await favourite.POST(new Request(url("/x"), json({ isFavourite: false })), ctx(room.id));
    expect(await isFavourite(room.id, alice)).toBe(false);
  });

  it("answers FORBIDDEN to a non-member and VALIDATION to a bad body", async () => {
    const { room } = await roomsRepo.createRoom(db, alice.id, [bob.id]);
    signIn(carol);
    expect(
      (await favourite.POST(new Request(url("/x"), json({ isFavourite: true })), ctx(room.id)))
        .status,
    ).toBe(403);
    signIn(alice);
    for (const body of [{}, { isFavourite: "yes" }]) {
      expect((await favourite.POST(new Request(url("/x"), json(body)), ctx(room.id))).status).toBe(
        400,
      );
    }
    signIn(null);
    expect(
      (await favourite.POST(new Request(url("/x"), json({ isFavourite: true })), ctx(room.id)))
        .status,
    ).toBe(401);
  });
});

describe("GET /api/me", () => {
  it("returns the signed-in user without the password hash", async () => {
    const response = await me.GET(new Request(url("/api/me")), undefined);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: alice.id,
      username: "alice",
      displayName: expect.any(String),
      isBot: false,
    });
  });

  it("answers 401 when nobody is signed in", async () => {
    signIn(null);
    expect((await me.GET(new Request(url("/api/me")), undefined)).status).toBe(401);
  });
});

describe("GET /api/users", () => {
  it("lists everyone except me and the bot, by name", async () => {
    const response = await users.GET(new Request(url("/api/users")), undefined);
    const body = (await response.json()) as { users: Array<{ username: string }> };
    expect(response.status).toBe(200);
    expect(body.users.map((u) => u.username)).toEqual(["bob", "carol"]);
  });
});
