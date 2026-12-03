import type { Room, User } from "@chat/contracts";
import { describe, expect, it } from "vitest";
import { formatTime, memberNames, roomTitle, toMessageItems } from "./view";

const user = (id: string, displayName: string): User => ({
  id,
  username: id,
  displayName,
  isBot: false,
});
const base = {
  lastMessageAt: null,
  lastReadAt: null,
  unreadCount: 0,
  isFavourite: false,
  lastMessage: null,
  createdAt: "2026-01-01T00:00:00.000Z",
};
const direct: Room = {
  ...base,
  id: "r1",
  kind: "direct",
  title: null,
  members: [user("me", "Me"), user("b", "Bob")],
};
const group: Room = {
  ...base,
  id: "r2",
  kind: "group",
  title: null,
  members: [user("me", "Me"), user("b", "Bob"), user("c", "Carol")],
};

describe("roomTitle", () => {
  it("uses the other person for a direct chat", () => {
    expect(roomTitle(direct, "me", "?")).toBe("Bob");
  });
  it("uses the group title, or the member names when there is none", () => {
    expect(roomTitle({ ...group, title: "Trip" }, "me", "?")).toBe("Trip");
    expect(roomTitle(group, "me", "?")).toBe("Me, Bob, Carol");
  });
  it("falls back when nobody else is in the room", () => {
    expect(roomTitle({ ...direct, members: [user("me", "Me")] }, "me", "Chat")).toBe("Chat");
  });
});

describe("memberNames", () => {
  it("lists everybody except me", () => {
    expect(memberNames(group, "me")).toBe("Bob, Carol");
  });
});

describe("formatTime", () => {
  const now = new Date(2026, 5, 15, 14, 0).getTime();
  it("shows the time today, the weekday this week and the date before that", () => {
    expect(formatTime(new Date(2026, 5, 15, 9, 5).toISOString(), now)).toBe("09:05");
    expect(formatTime(new Date(2026, 5, 13, 9, 5).toISOString(), now)).toBe("Sat");
    expect(formatTime(new Date(2026, 4, 1, 9, 5).toISOString(), now)).toBe("May 1");
  });
});

describe("toMessageItems", () => {
  const now = new Date(2026, 5, 15, 14, 0).getTime();
  const item = (key: string, senderId: string) => ({
    key,
    senderId,
    text: key,
    createdAt: new Date(2026, 5, 15, 9, 5).toISOString(),
    status: "sent" as const,
  });

  it("marks where a run of messages from one sender starts and ends", () => {
    const items = toMessageItems(
      [item("a", "b"), item("b", "b"), item("c", "b")],
      group,
      "me",
      now,
      "?",
    );
    expect(
      items.map(({ senderName, senderId, avatarName, tight }) => ({
        senderName,
        senderId,
        avatarName,
        tight,
      })),
    ).toEqual([
      { senderName: "Bob", senderId: undefined, avatarName: "Bob", tight: true },
      { senderName: undefined, senderId: undefined, avatarName: "Bob", tight: true },
      { senderName: undefined, senderId: "b", avatarName: "Bob", tight: false },
    ]);
  });

  it("keeps my own status and gives my message no sender details", () => {
    const [mine] = toMessageItems([item("a", "me")], group, "me", now, "?");
    expect(mine).toMatchObject({
      own: true,
      status: "sent",
      indent: false,
      senderName: undefined,
      senderId: undefined,
      avatarName: undefined,
    });
  });

  it("shows no sender details in a direct chat", () => {
    const [other] = toMessageItems([item("a", "b")], direct, "me", now, "?");
    expect(other).toMatchObject({
      own: false,
      indent: false,
      senderName: undefined,
      senderId: undefined,
      avatarName: undefined,
    });
  });

  it("falls back to the unknown name for a sender outside the room", () => {
    const [unknown] = toMessageItems([item("a", "ghost")], group, "me", now, "Unknown");
    expect(unknown).toMatchObject({ senderName: "Unknown", avatarName: "Unknown" });
  });
});
