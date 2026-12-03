import type {
  CreateRoomRequest,
  CreateRoomResponse,
  HistoryResponse,
  Message,
  MessageSendAck,
  Room,
  User,
} from "@chat/contracts";

export type ConnectionStatus = "online" | "connecting" | "offline" | "unauthenticated";

export type SyncRoom = { roomId: string; lastMessageAt: string };

export type SendInput = { roomId: string; text: string; clientMsgId: string };

export type TransportEvents = {
  onMessage: (message: Message) => void;
  onTyping: (event: { roomId: string; userId: string }) => void;
  onRoomAdded: (room: Room) => void;
  onConnection: (status: ConnectionStatus) => void;
};

export type Transport = {
  getMe: () => Promise<User>;
  listUsers: () => Promise<User[]>;
  listRooms: () => Promise<Room[]>;
  createRoom: (request: CreateRoomRequest) => Promise<CreateRoomResponse>;
  getHistory: (
    roomId: string,
    query: { before?: string; limit?: number },
  ) => Promise<HistoryResponse>;
  markRead: (roomId: string, readAt: string) => Promise<void>;
  setFavourite: (roomId: string, isFavourite: boolean) => Promise<void>;
  sendMessage: (input: SendInput) => Promise<MessageSendAck>;
  sendTyping: (roomId: string) => void;
  syncRooms: (rooms: SyncRoom[]) => Promise<void>;
  subscribe: (events: Partial<TransportEvents>) => () => void;
};
