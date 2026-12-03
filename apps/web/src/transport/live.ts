import {
  AppError,
  apiErrorSchema,
  type Ack,
  type CreateRoomRequest,
  type CreateRoomResponse,
  type HistoryResponse,
  type Message,
  type MessageSendAck,
  type Room,
  type User,
} from "@chat/contracts";
import { io, type Socket } from "socket.io-client";
import { createEmitter } from "./emitter";
import type { SendInput, SyncRoom, Transport, TransportEvents } from "./types";

const ACK_TIMEOUT_MS = 10_000;

const SOCKET_EVENTS = {
  "message:new": "onMessage",
  typing: "onTyping",
  "room:added": "onRoomAdded",
} as const;

type Connect = (url: string, options: Record<string, unknown>) => Socket;

type LiveOptions = {
  messagingUrl: string;
  fetch?: typeof fetch;
  connect?: Connect;
};

type SyncAck = { rooms: Array<{ roomId: string; messages: Message[] }> };

export class LiveTransport implements Transport {
  private socket: Socket | undefined;
  private readonly events = createEmitter();
  private readonly http: typeof fetch;
  private readonly connectSocket: Connect;
  private readonly url: string;

  constructor(options: LiveOptions) {
    this.url = options.messagingUrl;
    this.http = options.fetch ?? ((...args) => fetch(...args));
    this.connectSocket = options.connect ?? ((url, opts) => io(url, opts));
  }

  private async rest<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await this.http(path, {
      ...init,
      headers: {
        ...(init.body !== undefined && init.body !== null
          ? { "content-type": "application/json" }
          : {}),
      },
    });
    if (response.status === 204) return undefined as T;
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const parsed = apiErrorSchema.safeParse(body);
      const error = parsed.success
        ? new AppError(parsed.data.error.code, parsed.data.error.fields)
        : new AppError("INTERNAL");
      if (error.code === "UNAUTHENTICATED") this.events.emit("onConnection", "unauthenticated");
      throw error;
    }
    return body as T;
  }

  getMe() {
    return this.rest<User>("/api/me");
  }

  async listUsers() {
    return (await this.rest<{ users: User[] }>("/api/users")).users;
  }

  async listRooms() {
    return (await this.rest<{ rooms: Room[] }>("/api/rooms")).rooms;
  }

  createRoom(request: CreateRoomRequest) {
    return this.rest<CreateRoomResponse>("/api/rooms", {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  getHistory(roomId: string, query: { before?: string; limit?: number }) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) params.set(key, String(value));
    const suffix = params.size > 0 ? `?${params}` : "";
    return this.rest<HistoryResponse>(`/api/rooms/${roomId}/messages${suffix}`);
  }

  markRead(roomId: string, readAt: string) {
    return this.rest<void>(`/api/rooms/${roomId}/read`, {
      method: "POST",
      body: JSON.stringify({ readAt }),
    });
  }

  setFavourite(roomId: string, isFavourite: boolean) {
    return this.rest<void>(`/api/rooms/${roomId}/favourite`, {
      method: "POST",
      body: JSON.stringify({ isFavourite }),
    });
  }

  private requireSocket(): Socket {
    if (this.socket?.connected !== true) throw new Error("not connected");
    return this.socket;
  }

  private async request<T>(event: string, payload: Record<string, unknown>): Promise<T> {
    const ack = (await this.requireSocket()
      .timeout(ACK_TIMEOUT_MS)
      .emitWithAck(event, payload)) as Ack<T>;
    if (!ack.ok) {
      if (ack.error.code === "UNAUTHENTICATED") this.events.emit("onConnection", "unauthenticated");
      throw new AppError(ack.error.code, ack.error.fields);
    }
    return ack.data;
  }

  sendMessage(input: SendInput): Promise<MessageSendAck> {
    return this.request<MessageSendAck>("message:send", input);
  }

  sendTyping(roomId: string) {
    this.socket?.volatile.emit("typing", { roomId });
  }

  async syncRooms(rooms: SyncRoom[]) {
    if (rooms.length === 0) return;
    const { rooms: pages } = await this.request<SyncAck>("room:sync", { rooms });
    for (const page of pages) {
      for (const message of page.messages) this.events.emit("onMessage", message);
    }
  }

  private async fetchToken(): Promise<string | null> {
    try {
      return (await this.rest<{ token: string }>("/api/socket-token")).token;
    } catch (error) {
      if (error instanceof AppError && error.code === "UNAUTHENTICATED") return null;
      throw error;
    }
  }

  private open() {
    if (this.socket) return;
    const socket = this.connectSocket(this.url, {
      transports: ["websocket"],
      auth: (done: (data: Record<string, unknown>) => void) => {
        this.fetchToken().then(
          (token) => done(token !== null && token !== "" ? { token } : {}),
          () => done({}),
        );
      },
    });
    this.socket = socket;
    this.events.emit("onConnection", "connecting");

    socket.on("connect", () => this.events.emit("onConnection", "online"));
    socket.on("connect_error", (error) => {
      if (error.message === "UNAUTHENTICATED") {
        socket.disconnect();
        this.events.emit("onConnection", "unauthenticated");
      } else {
        this.events.emit("onConnection", "connecting");
      }
    });
    socket.on("disconnect", (reason) => {
      this.events.emit("onConnection", "connecting");
      if (reason === "io server disconnect") socket.connect();
    });
    for (const [event, name] of Object.entries(SOCKET_EVENTS)) {
      socket.on(event, (payload: unknown) => this.events.emit(name, payload as never));
    }
  }

  subscribe(events: Partial<TransportEvents>) {
    const remove = this.events.add(events);
    this.open();
    return () => {
      remove();
      setTimeout(() => {
        if (this.events.size > 0) return;
        this.socket?.close();
        this.socket = undefined;
      }, 0);
    };
  }
}
