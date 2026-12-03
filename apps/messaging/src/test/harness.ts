import { signSocketToken } from "@chat/contracts/token";
import { roomsRepo, usersRepo } from "@chat/db";
import { setupTestDb } from "@chat/db/test";
import { generateKeyPairSync } from "node:crypto";
import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { createMessagingServer } from "../server";

const pem = () =>
  generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

export const keys = pem();
export const otherKeys = pem();
export const ORIGIN = "http://localhost:3000";

type Options = {
  sendLimitPerMinute?: number;
  botDelayMs?: () => number;
};

type ConnectOptions = {
  now?: number;
  privateKey?: string;
  origin?: string;
  token?: string | null;
};

export async function startHarness(options: Options = {}) {
  const t = setupTestDb();
  await t.reset();
  const [alice, bob, carol] = [
    await t.makeUser("alice"),
    await t.makeUser("bob"),
    await t.makeUser("carol"),
  ];
  const bot = await usersRepo.create(t.db, {
    username: "bot",
    displayName: "Chat Bot",
    isBot: true,
  });

  const server = await createMessagingServer({
    db: t.db,
    listen: t.listen,
    publicKeys: { k1: keys.publicKey },
    webOrigin: ORIGIN,
    sendLimitPerMinute: options.sendLimitPerMinute ?? 1000,
    botDelayMs: options.botDelayMs ?? (() => 20),
  });
  await new Promise<void>((resolve) => server.httpServer.listen(0, resolve));
  const { port } = server.httpServer.address() as AddressInfo;
  const url = `http://localhost:${port}`;
  const sockets = new Set<Socket>();

  async function open(userId: string, opts: ConnectOptions = {}): Promise<Socket> {
    const token =
      opts.token === undefined
        ? (
            await signSocketToken({
              userId,
              privateKeyPem: opts.privateKey ?? keys.privateKey,
              kid: "k1",
              ...(opts.now === undefined ? {} : { now: opts.now }),
            })
          ).token
        : opts.token;
    const socket = connect(url, {
      auth: token === null ? {} : { token },
      transports: ["websocket"],
      reconnection: false,
      extraHeaders: { origin: opts.origin ?? ORIGIN },
    });
    sockets.add(socket);
    return socket;
  }

  async function client(userId: string, opts: ConnectOptions = {}): Promise<Socket> {
    const socket = await open(userId, opts);
    await new Promise<void>((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    });
    return socket;
  }

  return {
    ...t,
    users: { alice, bob, carol, bot },
    url,
    open,
    client,
    direct: (a: { id: string }, b: { id: string }) =>
      roomsRepo.createRoom(t.db, a.id, [b.id]).then((r) => r.room),
    async stop() {
      for (const socket of sockets) socket.close();
      await server.close();
      await t.close();
    },
  };
}

export type Harness = Awaited<ReturnType<typeof startHarness>>;

export function request<T>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return socket.timeout(5000).emitWithAck(event, payload) as Promise<T>;
}

export function next<T = unknown>(socket: Socket, event: string, ms = 5000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no ${event} within ${ms} ms`)), ms);
    socket.once(event, (value: T) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}

export function record(socket: Socket, event: string): unknown[] {
  const seen: unknown[] = [];
  socket.on(event, (value: unknown) => seen.push(value));
  return seen;
}

export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
