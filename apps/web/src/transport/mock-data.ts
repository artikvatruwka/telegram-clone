import type { User } from "@chat/contracts";

export function uuid(n: number) {
  return `0198a3b4-7c5d-7a11-8b2e-${n.toString().padStart(12, "0")}`;
}

function person(n: number, username: string, displayName: string, isBot = false): User {
  return { id: uuid(n), username, displayName, isBot };
}

export const ME = person(1, "alice", "Alice Johnson");
const BOB = person(2, "bob", "Bob Smith");
const CAROL = person(3, "carol", "Carol Diaz");
const DAVE = person(4, "dave", "Dave Lee");
export const BOT = person(5, "bot", "Chat Bot", true);

export const USERS = [ME, BOB, CAROL, DAVE, BOT];

type SeedRoom = {
  members: string[];
  title: string | null;
  read: number;
  lines: Array<[string, string]>;
};

export const SEED_ROOMS: SeedRoom[] = [
  {
    members: [ME.id, BOB.id],
    title: null,
    read: 2,
    lines: [
      [BOB.id, "Hey Alice, did you see the new design?"],
      [ME.id, "Not yet, send me the link"],
      [BOB.id, "Here it is. Looks clean, right?"],
      [BOB.id, "Tell me what you think when you have a minute."],
    ],
  },
  {
    members: [ME.id, CAROL.id],
    title: null,
    read: 3,
    lines: [
      [ME.id, "Lunch tomorrow?"],
      [CAROL.id, "Sure, 12:30 at the usual place"],
      [ME.id, "Perfect"],
    ],
  },
  {
    members: [ME.id, BOB.id, CAROL.id, DAVE.id],
    title: "Weekend plans",
    read: 1,
    lines: [
      [DAVE.id, "Who is in for the hike on Saturday?"],
      [CAROL.id, "Me!"],
      [BOB.id, "Count me in"],
      [DAVE.id, "Pack warm clothes, it will be cold."],
    ],
  },
  {
    members: [ME.id, BOT.id],
    title: null,
    read: 1,
    lines: [[BOT.id, "Hi! I am the demo bot. Write me something."]],
  },
];
