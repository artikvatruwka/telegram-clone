import {
  AppError,
  createRoomRequest,
  directPairKey,
  messageText,
  parseOrThrow,
  toSendAck,
  type CreateRoomRequest,
  type CreateRoomResponse,
  type HistoryResponse,
  type Message,
  type MessageSendAck,
  type Room,
} from "@chat/contracts";
import { createEmitter } from "./emitter";
import { BOT, ME, SEED_ROOMS, USERS, uuid } from "./mock-data";
import type { ConnectionStatus, SendInput, Transport, TransportEvents } from "./types";

type MockOptions = {
  delay?: () => number;
  botDelay?: () => number;
  now?: () => number;
};

type MockRoom = {
  id: string;
  kind: Room["kind"];
  title: string | null;
  pairKey: string | null;
  memberIds: string[];
  lastMessageAt: string | null;
  lastReadAt: string | null;
  isFavourite: boolean;
  createdAt: string;
};

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

export class MockTransport implements Transport {
  failing = false;
  online = true;

  private readonly users = USERS;
  private readonly rooms = new Map<string, MockRoom>();
  private readonly messages = new Map<string, Message[]>();
  private readonly events = createEmitter();
  private readonly delay: () => number;
  private readonly botDelay: () => number;
  private readonly now: () => number;
  private counter = 100;

  constructor(options: MockOptions = {}) {
    this.delay = options.delay ?? (() => randomBetween(300, 800));
    this.botDelay = options.botDelay ?? (() => randomBetween(1000, 2000));
    this.now = options.now ?? Date.now;
    this.seed();
  }

  async getMe() {
    await this.request();
    return ME;
  }

  async listUsers() {
    await this.request();
    return this.users.filter((user) => user.id !== ME.id && !user.isBot);
  }

  async listRooms() {
    await this.request();
    return [...this.rooms.values()].map((room) => this.toRoom(room));
  }

  async createRoom(request: CreateRoomRequest): Promise<CreateRoomResponse> {
    await this.request();
    const { memberIds, title } = parseOrThrow(createRoomRequest, request);
    if (memberIds.some((id) => !this.users.some((user) => user.id === id))) {
      throw new AppError("NOT_FOUND");
    }
    const [only] = memberIds;
    if (memberIds.length === 1 && only !== undefined) {
      const key = directPairKey(ME.id, only);
      const existing = [...this.rooms.values()].find((room) => room.pairKey === key);
      if (existing) return { room: this.toRoom(existing), created: false };
      return { room: this.toRoom(this.addRoom("direct", [ME.id, only], null, key)), created: true };
    }
    const members = [...new Set([ME.id, ...memberIds])];
    return {
      room: this.toRoom(this.addRoom("group", members, title ?? null, null)),
      created: true,
    };
  }

  async getHistory(
    roomId: string,
    query: { before?: string; limit?: number },
  ): Promise<HistoryResponse> {
    await this.request();
    this.requireMember(roomId);
    const limit = query.limit ?? 30;
    const before = query.before === undefined ? undefined : Date.parse(query.before);
    const all = (this.messages.get(roomId) ?? []).filter(
      (message) => before === undefined || Date.parse(message.createdAt) < before,
    );
    return { messages: all.slice(-limit), hasMore: all.length > limit };
  }

  async markRead(roomId: string, readAt: string) {
    await this.request();
    const room = this.requireMember(roomId);
    const target =
      room.lastMessageAt === null
        ? readAt
        : new Date(Math.min(Date.parse(readAt), Date.parse(room.lastMessageAt))).toISOString();
    if (room.lastReadAt === null || Date.parse(target) > Date.parse(room.lastReadAt)) {
      room.lastReadAt = target;
    }
  }

  async setFavourite(roomId: string, isFavourite: boolean) {
    await this.request();
    this.requireMember(roomId).isFavourite = isFavourite;
  }

  async sendMessage(input: SendInput): Promise<MessageSendAck> {
    await this.request();
    const text = parseOrThrow(messageText, input.text);
    const room = this.requireMember(input.roomId);
    const stored = this.messages.get(room.id) ?? [];
    const duplicate = stored.find(
      (message) => message.senderId === ME.id && message.clientMsgId === input.clientMsgId,
    );
    const message = duplicate ?? this.store(room, ME.id, text, { clientMsgId: input.clientMsgId });
    if (!duplicate) {
      room.lastReadAt =
        room.lastReadAt === null || Date.parse(message.createdAt) > Date.parse(room.lastReadAt)
          ? message.createdAt
          : room.lastReadAt;
      if (room.memberIds.includes(BOT.id)) this.scheduleBot(room);
    }
    return toSendAck(message);
  }

  async syncRooms() {}

  sendTyping() {}

  subscribe(events: Partial<TransportEvents>) {
    const remove = this.events.add(events);
    events.onConnection?.(this.status());
    return remove;
  }

  setFailing(failing: boolean) {
    this.failing = failing;
  }

  setOnline(online: boolean) {
    this.online = online;
    this.events.emit("onConnection", this.status());
  }

  simulateIncoming(roomId?: string) {
    const candidates = [...this.rooms.values()].filter(
      (room) => !room.memberIds.includes(BOT.id) && (roomId === undefined || room.id === roomId),
    );
    const room = candidates[Math.floor(Math.random() * candidates.length)];
    if (!room) return;
    const others = room.memberIds.filter((id) => id !== ME.id);
    const sender = others[Math.floor(Math.random() * others.length)];
    if (sender === undefined || sender === "") return;
    this.events.emit("onTyping", { roomId: room.id, userId: sender });
    setTimeout(() => {
      this.store(room, sender, "Are you there? Just checking in.", {
        clientMsgId: crypto.randomUUID(),
      });
    }, 1200);
  }

  private status(): ConnectionStatus {
    return this.online ? "online" : "offline";
  }

  private async request() {
    await new Promise((resolve) => setTimeout(resolve, this.delay()));
    if (!this.online) throw new Error("offline");
    if (this.failing) throw new AppError("INTERNAL");
  }

  private requireMember(roomId: string) {
    const room = this.rooms.get(roomId);
    if (!room) throw new AppError("NOT_FOUND");
    if (!room.memberIds.includes(ME.id)) throw new AppError("FORBIDDEN");
    return room;
  }

  private scheduleBot(room: MockRoom) {
    const wait = this.botDelay();
    setTimeout(() => this.events.emit("onTyping", { roomId: room.id, userId: BOT.id }), wait / 3);
    setTimeout(() => {
      this.store(room, BOT.id, "Got it. I am a demo bot, so that is all I can say.", {
        clientMsgId: crypto.randomUUID(),
      });
    }, wait);
  }

  private store(
    room: MockRoom,
    senderId: string,
    text: string,
    opts: { clientMsgId: string; id?: string; createdAt?: string },
  ) {
    const requested = opts.createdAt === undefined ? this.now() : Date.parse(opts.createdAt);
    const last =
      room.lastMessageAt === null ? Number.NEGATIVE_INFINITY : Date.parse(room.lastMessageAt);
    const ms = Math.max(requested, last + 1);
    const createdAt = new Date(ms).toISOString();
    const message: Message = {
      id: opts.id ?? crypto.randomUUID(),
      roomId: room.id,
      senderId,
      clientMsgId: opts.clientMsgId,
      text,
      createdAt,
    };
    room.lastMessageAt = message.createdAt;
    this.messages.set(room.id, [...(this.messages.get(room.id) ?? []), message]);
    this.events.emit("onMessage", message);
    return message;
  }

  private toRoom(room: MockRoom): Room {
    const stored = this.messages.get(room.id) ?? [];
    const readMs =
      room.lastReadAt === null ? Number.NEGATIVE_INFINITY : Date.parse(room.lastReadAt);
    return {
      id: room.id,
      kind: room.kind,
      title: room.title,
      members: room.memberIds.flatMap((id) => this.users.find((user) => user.id === id) ?? []),
      lastMessageAt: room.lastMessageAt,
      lastReadAt: room.lastReadAt,
      unreadCount: stored.filter((message) => Date.parse(message.createdAt) > readMs).length,
      isFavourite: room.isFavourite,
      lastMessage: stored.at(-1) ?? null,
      createdAt: room.createdAt,
    };
  }

  private addRoom(
    kind: "direct" | "group",
    memberIds: string[],
    title: string | null,
    pair: string | null,
  ) {
    const room: MockRoom = {
      id: uuid(++this.counter),
      kind,
      title,
      pairKey: pair,
      memberIds,
      lastMessageAt: null,
      lastReadAt: null,
      isFavourite: false,
      createdAt: new Date(this.now()).toISOString(),
    };
    this.rooms.set(room.id, room);
    this.messages.set(room.id, []);
    return room;
  }

  private seed() {
    const start = this.now() - 3 * 60 * 60 * 1000;
    let tick = 0;
    for (const entry of SEED_ROOMS) {
      const [a, b] = entry.members;
      const pairKey =
        entry.members.length === 2 && a !== undefined && b !== undefined
          ? directPairKey(a, b)
          : null;
      const direct = pairKey !== null;
      const room = this.addRoom(direct ? "direct" : "group", entry.members, entry.title, pairKey);
      for (const [sender, text] of entry.lines) {
        tick += 1;
        this.store(room, sender, text, {
          id: uuid(1000 + tick),
          clientMsgId: uuid(5000 + tick),
          createdAt: new Date(start + tick * 7 * 60 * 1000).toISOString(),
        });
      }
      const stored = this.messages.get(room.id) ?? [];
      room.lastReadAt = entry.read > 0 ? (stored[entry.read - 1]?.createdAt ?? null) : null;
    }
  }
}
