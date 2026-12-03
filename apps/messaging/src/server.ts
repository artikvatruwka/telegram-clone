import { verifySocketToken } from "@chat/contracts/token";
import { AppError } from "@chat/contracts";
import { ping, roomsRepo, usersRepo, type Db } from "@chat/db";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { z } from "zod";
import { createBot } from "./bot";
import { roomChannel, userChannel } from "./channels";
import { registerHandlers } from "./handlers";
import type { MessagingServer } from "./types";

export type MessagingDeps = {
  db: Db;
  listen: (
    channel: string,
    onNotify: (payload: string) => void,
  ) => Promise<{ unlisten: () => Promise<void> }>;
  publicKeys: Record<string, string>;
  webOrigin: string;
  sendLimitPerMinute: number;
  botDelayMs?: () => number;
};

export async function createMessagingServer(deps: MessagingDeps) {
  const { db } = deps;

  const httpServer = createServer((request, response) => {
    if (request.method === "GET" && request.url === "/healthz") {
      ping(db).then(
        () =>
          response.writeHead(200, { "content-type": "application/json" }).end('{"status":"ok"}'),
        (error: unknown) => {
          console.error("health check failed", error);
          response.writeHead(503).end();
        },
      );
      return;
    }
    response.writeHead(404).end();
  });

  const io: MessagingServer = new Server(httpServer, {
    cors: { origin: deps.webOrigin },
    maxHttpBufferSize: 100_000,
    allowRequest: (request, callback) => {
      const { origin } = request.headers;
      callback(null, origin === undefined || origin === deps.webOrigin);
    },
  });

  const bot = createBot({
    db,
    io,
    botId: (await usersRepo.findByUsername(db, "bot"))?.id,
    delayMs: deps.botDelayMs ?? (() => 1000 + Math.random() * 1000),
  });

  async function authenticate(socket: Parameters<Parameters<MessagingServer["use"]>[0]>[0]) {
    const { token } = socket.handshake.auth as { token?: unknown };
    if (typeof token !== "string") throw new AppError("UNAUTHENTICATED");
    const { userId, expiresAt } = await verifySocketToken(token, deps.publicKeys);
    const roomIds = await roomsRepo.listRoomIdsOfUser(db, userId);
    socket.data.userId = userId;
    socket.data.expiresAt = expiresAt;
    socket.data.roomIds = roomIds;
  }

  io.use((socket, next) => {
    authenticate(socket).then(
      () => next(),
      (error: unknown) => {
        if (!(error instanceof AppError)) console.error("socket setup failed", error);
        next(new Error(error instanceof AppError ? error.code : "INTERNAL"));
      },
    );
  });

  io.on("connection", (socket) => {
    const { userId, expiresAt, roomIds } = socket.data;
    void socket.join([userChannel(userId), ...roomIds.map(roomChannel)]);
    registerHandlers(socket, {
      db,
      io,
      bot,
      sendLimitPerMinute: deps.sendLimitPerMinute,
    });

    const expiry = setTimeout(
      () => {
        socket.emit("auth:expired");
        socket.disconnect(true);
      },
      Math.max(0, expiresAt - Date.now()),
    );
    socket.on("disconnect", () => clearTimeout(expiry));
  });

  async function addToRoom(roomId: string) {
    try {
      const members = await roomsRepo.listForRoomMembers(db, roomId);
      for (const { userId, room } of members) {
        io.in(userChannel(userId)).socketsJoin(roomChannel(roomId));
        io.to(userChannel(userId)).emit("room:added", room);
      }
    } catch (error) {
      console.error("room:added failed", roomId, error);
    }
  }

  const listener = await deps.listen(roomsRepo.ROOM_ADDED_CHANNEL, (payload) => {
    const roomId = z.uuid().safeParse(payload);
    if (roomId.success) void addToRoom(roomId.data);
  });

  return {
    httpServer,
    io,
    async close() {
      bot.stop();
      await listener.unlisten();
      await io.close();
    },
  };
}
