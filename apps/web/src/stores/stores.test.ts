import type { Message, Room, User } from "@chat/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { useMessagesStore } from "./messages";
import { unreadCount, useRoomsStore } from "./rooms";
import { TYPING_MS, useUiStore } from "./ui";
import { selectConnection, useConnectionStore } from "./connection";

const uuid = (n: number) => `0198a3b4-7c5d-7a11-8b2e-${n.toString().padStart(12, "0")}`;
const ROOM = uuid(10);
const ME = uuid(1);
const OTHER = uuid(2);

const message = (n: number, overrides: Partial<Message> = {}): Message => ({
  id: uuid(100 + n),
  roomId: ROOM,
  senderId: OTHER,
  clientMsgId: uuid(200 + n),
  text: `m${n}`,
  createdAt: new Date(2026, 0, 1, 10, n).toISOString(),
  ...overrides,
});

const user = (id: string): User => ({ id, username: id, displayName: id, isBot: false });

const room = (
  id: string,
  n: number,
  minute: number,
  readMinute: number | null = null,
  unread = 0,
): Room => ({
  id,
  kind: "direct",
  title: null,
  members: [user(ME), user(OTHER)],
  lastMessageAt: new Date(2026, 0, 1, 10, minute).toISOString(),
  lastReadAt: readMinute === null ? null : new Date(2026, 0, 1, 10, readMinute).toISOString(),
  unreadCount: unread,
  isFavourite: false,
  lastMessage: message(n, {
    roomId: id,
    createdAt: new Date(2026, 0, 1, 10, minute).toISOString(),
  }),
  createdAt: new Date(2026, 0, 1).toISOString(),
});

beforeEach(() => {
  useMessagesStore.setState({ byRoom: {} });
  useRoomsStore.setState({
    me: null,
    users: [],
    rooms: {},
    order: [],
    loaded: false,
    status: "idle",
    error: null,
  });
  useUiStore.setState({ pendingRoomId: null, drafts: {}, typing: {} });
  useConnectionStore.setState({ transport: "connecting", browserOnline: true });
});

describe("messages store", () => {
  it("keeps sent messages in timestamp order and pending ones last", () => {
    const store = useMessagesStore.getState();
    store.setHistory(ROOM, [message(2), message(1)], false);
    store.addPending(ROOM, {
      key: "p",
      senderId: ME,
      text: "later",
      createdAt: new Date().toISOString(),
      status: "pending",
    });
    store.receive(message(3));
    expect(useMessagesStore.getState().byRoom[ROOM]?.items.map((i) => i.key)).toEqual([
      message(1).clientMsgId,
      message(2).clientMsgId,
      message(3).clientMsgId,
      "p",
    ]);
  });

  it("turns a pending message into the sent one without a duplicate when message:new arrives first", () => {
    const store = useMessagesStore.getState();
    const clientMsgId = uuid(999);
    store.addPending(ROOM, {
      key: clientMsgId,
      senderId: ME,
      text: "hi",
      createdAt: "",
      status: "pending",
    });
    store.receive(message(1, { senderId: ME, clientMsgId, text: "hi" }));
    store.confirm(ROOM, { clientMsgId, id: uuid(101), createdAt: message(1).createdAt });
    const items = useMessagesStore.getState().byRoom[ROOM]?.items ?? [];
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ status: "sent", createdAt: message(1).createdAt });
  });

  it("confirms, fails and retries by key", () => {
    const store = useMessagesStore.getState();
    store.addPending(ROOM, { key: "k", senderId: ME, text: "x", createdAt: "", status: "pending" });
    store.setStatus(ROOM, "k", "failed");
    expect(useMessagesStore.getState().byRoom[ROOM]?.items[0]?.status).toBe("failed");
    store.confirm(ROOM, {
      clientMsgId: "k",
      id: uuid(7),
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    expect(useMessagesStore.getState().byRoom[ROOM]?.items[0]).toMatchObject({
      status: "sent",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
  });

  it("keeps failed messages when history is loaded again", () => {
    const store = useMessagesStore.getState();
    store.addPending(ROOM, { key: "k", senderId: ME, text: "x", createdAt: "", status: "failed" });
    store.setHistory(ROOM, [message(1)], false);
    expect(useMessagesStore.getState().byRoom[ROOM]?.items.map((i) => i.key)).toEqual([
      message(1).clientMsgId,
      "k",
    ]);
  });
});

describe("rooms store", () => {
  it("orders rooms by last activity and counts unread", () => {
    useRoomsStore.getState().setRooms([room(uuid(11), 3, 5, 1, 2), room(uuid(12), 1, 30, 1, 0)]);
    const state = useRoomsStore.getState();
    expect(state.order).toEqual([uuid(12), uuid(11)]);
    expect(state.loaded).toBe(true);
    expect(unreadCount(state.rooms[uuid(11)] as Room)).toBe(2);
    expect(unreadCount(state.rooms[uuid(12)] as Room)).toBe(0);
  });

  it("moves a room to the top on a new message and ignores old or unknown ones", () => {
    useRoomsStore.getState().setRooms([room(uuid(11), 1, 5), room(uuid(12), 1, 30)]);
    const fresh = new Date(2026, 0, 1, 11).toISOString();
    useRoomsStore.getState().applyMessage(message(2, { roomId: uuid(11), createdAt: fresh }));
    expect(useRoomsStore.getState().order[0]).toBe(uuid(11));
    expect(useRoomsStore.getState().rooms[uuid(11)]?.lastMessageAt).toBe(fresh);
    expect(useRoomsStore.getState().rooms[uuid(11)]?.unreadCount).toBe(1);
    useRoomsStore.getState().applyMessage(message(1, { roomId: uuid(11) }));
    useRoomsStore.getState().applyMessage(message(9, { roomId: uuid(77) }));
    expect(useRoomsStore.getState().rooms[uuid(11)]?.lastMessageAt).toBe(fresh);
    expect(useRoomsStore.getState().rooms[uuid(77)]).toBeUndefined();
  });

  it("marks read only forward", () => {
    useRoomsStore.getState().setRooms([room(uuid(11), 5, 5, 2, 1)]);
    const last = new Date(2026, 0, 1, 10, 5).toISOString();
    useRoomsStore.getState().markRead(uuid(11), last);
    useRoomsStore.getState().markRead(uuid(11), new Date(2026, 0, 1, 10, 3).toISOString());
    expect(useRoomsStore.getState().rooms[uuid(11)]?.lastReadAt).toBe(last);
    expect(useRoomsStore.getState().rooms[uuid(11)]?.unreadCount).toBe(0);
  });
});

describe("ui store", () => {
  it("keeps a draft per room", () => {
    useUiStore.getState().setDraft("a", "one");
    useUiStore.getState().setDraft("b", "two");
    expect(useUiStore.getState().drafts).toEqual({ a: "one", b: "two" });
  });

  it("drops typing entries after they expire", () => {
    const ui = useUiStore.getState();
    ui.setTyping("a", "u1", 1000);
    ui.setTyping("a", "u2", 2500);
    ui.pruneTyping(1000 + TYPING_MS - 1);
    expect(Object.keys(useUiStore.getState().typing.a ?? {})).toEqual(["u1", "u2"]);
    ui.pruneTyping(1000 + TYPING_MS);
    expect(Object.keys(useUiStore.getState().typing.a ?? {})).toEqual(["u2"]);
    ui.clearTyping("a", "u2");
    expect(useUiStore.getState().typing.a).toEqual({});
  });
});

describe("connection store", () => {
  it("shows offline whenever the browser is offline", () => {
    useConnectionStore.getState().setTransport("online");
    expect(selectConnection(useConnectionStore.getState())).toBe("online");
    useConnectionStore.getState().setBrowserOnline(false);
    expect(selectConnection(useConnectionStore.getState())).toBe("offline");
  });
});

describe("rooms store favourites", () => {
  it("sets the flag for one room and ignores unknown rooms and no-op changes", () => {
    const store = useRoomsStore.getState();
    store.setRooms([room(ROOM, 2, 1), room(uuid(11), 1, 2)]);
    store.setFavourite(ROOM, true);
    expect(useRoomsStore.getState().rooms[ROOM]?.isFavourite).toBe(true);
    expect(useRoomsStore.getState().rooms[uuid(11)]?.isFavourite).toBe(false);

    const before = useRoomsStore.getState().rooms;
    store.setFavourite(ROOM, true);
    store.setFavourite(uuid(99), true);
    expect(useRoomsStore.getState().rooms).toBe(before);

    store.setFavourite(ROOM, false);
    expect(useRoomsStore.getState().rooms[ROOM]?.isFavourite).toBe(false);
  });
});
