import type { Message, Room, User } from "@chat/contracts";
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRoomsStore } from "../stores/rooms";
import { setTransport, type Transport } from "../transport";
import { useMarkRead } from "./use-mark-read";

const uuid = (n: number) => `0198a3b4-7c5d-7a11-8b2e-${n.toString().padStart(12, "0")}`;
const ROOM = uuid(10);
const ME: User = { id: uuid(1), username: "me", displayName: "Me", isBot: false };
const OTHER: User = { id: uuid(2), username: "other", displayName: "Other", isBot: false };

const LAST_AT = "2026-12-03T10:00:00.000Z";
const READ_AT = "2026-12-03T09:59:00.000Z";

const room = (lastSenderId: string): Room => {
  const lastMessage: Message = {
    id: uuid(100),
    roomId: ROOM,
    senderId: lastSenderId,
    clientMsgId: uuid(200),
    text: "x",
    createdAt: LAST_AT,
  };
  return {
    id: ROOM,
    kind: "direct",
    title: null,
    members: [ME, OTHER],
    lastMessageAt: LAST_AT,
    lastReadAt: READ_AT,
    unreadCount: 1,
    isFavourite: false,
    lastMessage,
    createdAt: LAST_AT,
  };
};

const markRead = vi.fn(() => Promise.resolve());

beforeEach(() => {
  markRead.mockClear();
  setTransport({ markRead } as unknown as Transport);
  useRoomsStore.setState({ me: ME, rooms: {}, order: [], loaded: true });
});

afterEach(() => setTransport(undefined));

describe("useMarkRead", () => {
  it("tells the server when the newest message is from someone else", () => {
    useRoomsStore.setState({ rooms: { [ROOM]: room(OTHER.id) } });
    renderHook(() => useMarkRead(ROOM));
    expect(markRead).toHaveBeenCalledWith(ROOM, LAST_AT);
    expect(useRoomsStore.getState().rooms[ROOM]?.lastReadAt).toBe(LAST_AT);
  });

  it("does not call the server for my own message, but clears it locally", () => {
    useRoomsStore.setState({ rooms: { [ROOM]: room(ME.id) } });
    renderHook(() => useMarkRead(ROOM));
    expect(markRead).not.toHaveBeenCalled();
    expect(useRoomsStore.getState().rooms[ROOM]?.lastReadAt).toBe(LAST_AT);
  });

  it("does nothing when everything is already read", () => {
    useRoomsStore.setState({ rooms: { [ROOM]: { ...room(OTHER.id), lastReadAt: LAST_AT } } });
    renderHook(() => useMarkRead(ROOM));
    expect(markRead).not.toHaveBeenCalled();
  });
});
