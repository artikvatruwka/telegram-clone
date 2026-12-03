import { byLastActivity, type Message, type Room, type User } from "@chat/contracts";
import { create } from "zustand";
import { getTransport } from "../transport";

type LoadStatus = "idle" | "loading" | "ready" | "error";

type RoomsState = {
  me: User | null;
  users: User[];
  rooms: Record<string, Room>;
  order: string[];
  loaded: boolean;
  status: LoadStatus;
  error: unknown;
  bootstrap: () => Promise<void>;
  setMe: (me: User) => void;
  setUsers: (users: User[]) => void;
  setRooms: (rooms: Room[]) => void;
  upsertRoom: (room: Room) => void;
  applyMessage: (message: Message) => void;
  markRead: (roomId: string, readAt: string) => void;
  setFavourite: (roomId: string, isFavourite: boolean) => void;
};

function sortIds(rooms: Record<string, Room>) {
  return Object.values(rooms)
    .sort(byLastActivity)
    .map((room) => room.id);
}

function patchRoom(
  state: RoomsState,
  roomId: string,
  change: (room: Room) => Room | null,
  resort = false,
): RoomsState | Partial<RoomsState> {
  const room = state.rooms[roomId];
  if (!room) return state;
  const next = change(room);
  if (!next) return state;
  const rooms = { ...state.rooms, [roomId]: next };
  return resort ? { rooms, order: sortIds(rooms) } : { rooms };
}

export const useRoomsStore = create<RoomsState>()((set, get) => ({
  me: null,
  users: [],
  rooms: {},
  order: [],
  loaded: false,
  status: "idle",
  error: null,
  bootstrap: async () => {
    if (get().status === "loading") return;
    set({ status: "loading", error: null });
    try {
      const [me, users, list] = await Promise.all([
        getTransport().getMe(),
        getTransport().listUsers(),
        getTransport().listRooms(),
      ]);
      const rooms = Object.fromEntries(list.map((room) => [room.id, room]));
      set({ me, users, rooms, order: sortIds(rooms), loaded: true, status: "ready" });
    } catch (error) {
      set({ status: "error", error });
    }
  },
  setMe: (me) => set({ me }),
  setUsers: (users) => set({ users }),
  setRooms: (list) => {
    const rooms = Object.fromEntries(list.map((room) => [room.id, room]));
    set({ rooms, order: sortIds(rooms), loaded: true });
  },
  upsertRoom: (room) =>
    set((state) => {
      const rooms = { ...state.rooms, [room.id]: room };
      return { rooms, order: sortIds(rooms) };
    }),
  applyMessage: (message) =>
    set((state) =>
      patchRoom(
        state,
        message.roomId,
        (room) => {
          if (
            room.lastMessageAt !== null &&
            Date.parse(message.createdAt) <= Date.parse(room.lastMessageAt)
          ) {
            return null;
          }
          const own = message.senderId === state.me?.id;
          return {
            ...room,
            lastMessageAt: message.createdAt,
            lastMessage: message,
            unreadCount: own ? room.unreadCount : room.unreadCount + 1,
          };
        },
        true,
      ),
    ),
  markRead: (roomId, readAt) =>
    set((state) =>
      patchRoom(state, roomId, (room) => {
        const target =
          room.lastMessageAt !== null && Date.parse(readAt) > Date.parse(room.lastMessageAt)
            ? room.lastMessageAt
            : readAt;
        if (room.lastReadAt !== null && Date.parse(target) <= Date.parse(room.lastReadAt)) {
          return null;
        }
        return { ...room, lastReadAt: target, unreadCount: 0 };
      }),
    ),
  setFavourite: (roomId, isFavourite) =>
    set((state) =>
      patchRoom(state, roomId, (room) =>
        room.isFavourite === isFavourite ? null : { ...room, isFavourite },
      ),
    ),
}));

export function unreadCount(room: Room) {
  return room.unreadCount;
}
