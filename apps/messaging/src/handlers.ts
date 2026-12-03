import { AppError, events, parseOrThrow, toApiError, toSendAck, type Ack } from "@chat/contracts";
import type { Db } from "@chat/db";
import { messagesRepo, roomsRepo } from "@chat/db";
import type { Bot } from "./bot";
import { roomChannel } from "./channels";
import type { MessagingServer, MessagingSocket } from "./types";

export type HandlerDeps = {
  db: Db;
  io: MessagingServer;
  bot: Bot;
  sendLimitPerMinute: number;
};

function createSendLimiter(maxPerMinute: number) {
  const windows = new Map<string, { count: number; resetAt: number }>();
  return (key: string) => {
    const now = Date.now();
    const current = windows.get(key);
    if (!current || current.resetAt <= now) {
      windows.set(key, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (current.count >= maxPerMinute) return false;
    current.count += 1;
    return true;
  };
}

export function registerHandlers(socket: MessagingSocket, deps: HandlerDeps) {
  const { db, io, bot } = deps;
  const { userId } = socket.data;
  const canSend = createSendLimiter(deps.sendLimitPerMinute);

  async function handle<T>(event: string, ack: unknown, work: () => Promise<T>): Promise<void> {
    const reply = typeof ack === "function" ? (ack as (result: Ack<T>) => void) : undefined;
    try {
      const data = await work();
      reply?.({ ok: true, data });
    } catch (error) {
      if (!(error instanceof AppError)) console.error(`event ${event} failed`, error);
      reply?.({ ok: false, error: toApiError(error).error });
    }
  }

  socket.on("message:send", (raw, ack) => {
    void handle("message:send", ack, async () => {
      if (!canSend(userId)) throw new AppError("RATE_LIMITED");
      const input = parseOrThrow(events.clientToServer["message:send"].payload, raw);
      const { message, deduped } = await messagesRepo.send(db, {
        roomId: input.roomId,
        senderId: userId,
        clientMsgId: input.clientMsgId,
        text: input.text,
      });
      if (!deduped) {
        io.to(roomChannel(message.roomId)).emit("message:new", message);
        void bot.maybeReply(message);
      }
      return toSendAck(message);
    });
  });

  socket.on("room:sync", (raw, ack) => {
    void handle("room:sync", ack, async () => {
      const input = parseOrThrow(events.clientToServer["room:sync"].payload, raw);
      const rooms = await messagesRepo.listAfterMany(
        db,
        userId,
        input.rooms.map(({ roomId, lastMessageAt }) => ({
          roomId,
          lastMessageAt: new Date(lastMessageAt),
        })),
        200,
      );
      return { rooms };
    });
  });

  socket.on("typing", (raw) => {
    void handle<void>("typing", undefined, async () => {
      const input = parseOrThrow(events.clientToServer.typing.payload, raw);
      if (!(await roomsRepo.isMember(db, input.roomId, userId))) return;
      socket.to(roomChannel(input.roomId)).emit("typing", { roomId: input.roomId, userId });
    });
  });
}
