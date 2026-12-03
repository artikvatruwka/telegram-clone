import { randomUUID } from "node:crypto";
import { createDb } from "../src/client";
import { hashPassword } from "../src/password";
import { messagesRepo, roomsRepo, usersRepo, type UserRow } from "../src/index";

const url = process.env.DATABASE_URL;
if (url === undefined || url === "") throw new Error("DATABASE_URL is not set");

const password = process.env.SEED_PASSWORD ?? "demo1234";
const users = [
  { username: "alice", displayName: "Alice", isBot: false },
  { username: "bob", displayName: "Bob", isBot: false },
  { username: "carol", displayName: "Carol", isBot: false },
  { username: "bot", displayName: "Chat Bot", isBot: true },
] as const;

const { db, close } = createDb(url, { max: 2 });
const byName = new Map<string, UserRow>();

for (const entry of users) {
  const existing = await usersRepo.findByUsername(db, entry.username);
  const stored =
    existing ??
    (await usersRepo.create(db, {
      username: entry.username,
      displayName: entry.displayName,
      passwordHash: entry.isBot ? null : await hashPassword(password),
      isBot: entry.isBot,
    }));
  byName.set(entry.username, stored);
}

function user(name: string): UserRow {
  const row = byName.get(name);
  if (!row) throw new Error(`unknown seed user ${name}`);
  return row;
}

const alreadySeeded = (await roomsRepo.listForUser(db, user("alice").id)).length > 0;

if (!alreadySeeded) {
  const chats = [
    {
      room: (await roomsRepo.createRoom(db, user("alice").id, [user("bob").id])).room,
      lines: [
        ["alice", "Hey Bob, how is it going?"],
        ["bob", "Good. Want to review the new design later?"],
        ["alice", "Sure, after lunch."],
      ],
    },
    {
      room: (await roomsRepo.createRoom(db, user("alice").id, [user("carol").id])).room,
      lines: [
        ["carol", "Are you free for a quick call?"],
        ["alice", "Give me ten minutes."],
      ],
    },
    {
      room: (await roomsRepo.createRoom(db, user("alice").id, [user("bot").id])).room,
      lines: [["bot", "Hi! Write me anything and I will answer in a second or two."]],
    },
    {
      room: (
        await roomsRepo.createRoom(db, user("alice").id, [user("bob").id, user("carol").id], "Team")
      ).room,
      lines: [
        ["alice", "Who is up for a hike on Saturday?"],
        ["bob", "Me! What time?"],
        ["carol", "Not before 9 please."],
      ],
    },
  ];

  for (const chat of chats) {
    for (const line of chat.lines) {
      const [name, text] = line;
      if (name === undefined || name === "" || text === undefined || text === "") continue;
      await messagesRepo.send(db, {
        roomId: chat.room.id,
        senderId: user(name).id,
        clientMsgId: randomUUID(),
        text,
      });
    }
  }
}

await close();
console.log(alreadySeeded ? "seed skipped" : "seed done");
