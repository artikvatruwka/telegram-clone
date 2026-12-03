import type { Message, MessageSendAck } from "@chat/contracts";
import { create } from "zustand";
import { getTransport } from "../transport";

type MessageStatus = "pending" | "sent" | "failed";
type LoadStatus = "idle" | "loading" | "ready" | "error";

type StoredMessage = {
  key: string;
  id?: string;
  senderId: string;
  text: string;
  createdAt: string;
  status: MessageStatus;
};

type RoomMessages = {
  items: StoredMessage[];
  hasMore: boolean;
  status: LoadStatus;
  error: unknown;
  olderLoading: boolean;
  olderError: unknown;
};

type MessagesState = {
  byRoom: Record<string, RoomMessages>;
  loadHistory: (roomId: string, before?: string) => Promise<void>;
  setHistory: (roomId: string, messages: Message[], hasMore: boolean) => void;
  receive: (message: Message) => void;
  addPending: (roomId: string, item: StoredMessage) => void;
  confirm: (roomId: string, ack: MessageSendAck) => void;
  setStatus: (roomId: string, key: string, status: MessageStatus) => void;
};

const PAGE = 30;

const empty: RoomMessages = {
  items: [],
  hasMore: false,
  status: "idle",
  error: null,
  olderLoading: false,
  olderError: null,
};

function fromMessage(message: Message): StoredMessage {
  return {
    key: message.clientMsgId,
    id: message.id,
    senderId: message.senderId,
    text: message.text,
    createdAt: message.createdAt,
    status: "sent",
  };
}

function order(items: StoredMessage[]) {
  const sent = items
    .filter((item) => item.status === "sent")
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const waiting = items.filter((item) => item.status !== "sent");
  return [...sent, ...waiting];
}

function merge(items: StoredMessage[], incoming: StoredMessage[]) {
  const byKey = new Map(items.map((item) => [item.key, item]));
  for (const item of incoming) byKey.set(item.key, item);
  return order([...byKey.values()]);
}

export const useMessagesStore = create<MessagesState>()((set, get) => {
  function update(roomId: string, change: (current: RoomMessages) => RoomMessages) {
    set((state) => ({
      byRoom: { ...state.byRoom, [roomId]: change(state.byRoom[roomId] ?? empty) },
    }));
  }

  function patchItem(roomId: string, key: string, patch: Partial<StoredMessage>) {
    update(roomId, (current) => ({
      ...current,
      items: current.items.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    }));
  }

  return {
    byRoom: {},
    loadHistory: async (roomId, before) => {
      const current = get().byRoom[roomId] ?? empty;
      if (before === undefined) {
        if (current.status === "loading") return;
        update(roomId, (room) => ({ ...room, status: "loading", error: null }));
      } else {
        if (current.olderLoading) return;
        update(roomId, (room) => ({ ...room, olderLoading: true, olderError: null }));
      }

      try {
        const page = await getTransport().getHistory(
          roomId,
          before === undefined ? { limit: PAGE } : { before, limit: PAGE },
        );
        get().setHistory(roomId, page.messages, page.hasMore);
        if (before !== undefined) {
          update(roomId, (room) => ({ ...room, olderLoading: false, olderError: null }));
        }
      } catch (error) {
        if (before === undefined) {
          update(roomId, (room) => ({ ...room, status: "error", error }));
        } else {
          update(roomId, (room) => ({ ...room, olderLoading: false, olderError: error }));
        }
      }
    },
    setHistory: (roomId, messages, hasMore) =>
      update(roomId, (current) => ({
        ...current,
        items: merge(current.items, messages.map(fromMessage)),
        hasMore,
        status: "ready",
        error: null,
      })),
    receive: (message) =>
      update(message.roomId, (current) => ({
        ...current,
        items: merge(current.items, [fromMessage(message)]),
      })),
    addPending: (roomId, item) =>
      update(roomId, (current) => ({ ...current, items: merge(current.items, [item]) })),
    confirm: (roomId, ack) =>
      update(roomId, (current) => ({
        ...current,
        items: order(
          current.items.map((item) =>
            item.key === ack.clientMsgId
              ? { ...item, id: ack.id, createdAt: ack.createdAt, status: "sent" }
              : item,
          ),
        ),
      })),
    setStatus: (roomId, key, status) => patchItem(roomId, key, { status }),
  };
});
