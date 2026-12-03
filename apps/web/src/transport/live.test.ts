import { describe, expect, it, vi } from "vitest";
import type { Message } from "@chat/contracts";
import type { Socket } from "socket.io-client";
import { LiveTransport } from "./live";
import type { ConnectionStatus } from "./types";

const ROOM = "0198a3b4-7c5d-7a11-8b2e-000000000010";
const USER = "0198a3b4-7c5d-7a11-8b2e-000000000001";
const message = (n: number): Message => ({
  id: `0198a3b4-7c5d-7a11-8b2e-0000000001${String(n).padStart(2, "0")}`,
  roomId: ROOM,
  senderId: USER,
  clientMsgId: `0198a3b4-7c5d-7a11-8b2e-0000000002${String(n).padStart(2, "0")}`,
  text: `m${n}`,
  createdAt: `2026-12-03T10:00:${String(n).padStart(2, "0")}.000Z`,
});

class FakeSocket {
  connected = false;
  handlers = new Map<string, (...args: never[]) => void>();
  emitted: Array<{ event: string; payload: Record<string, unknown> }> = [];
  acks: Array<(event: string, payload: Record<string, unknown>) => unknown> = [];
  volatile = {
    emit: (event: string, payload: Record<string, unknown>) => {
      if (this.connected) this.record(event, payload);
    },
  };
  connectCalls = 0;
  closed = false;
  authFn: ((done: (data: Record<string, unknown>) => void) => void) | undefined;

  on(event: string, handler: (...args: never[]) => void) {
    this.handlers.set(event, handler);
    return this;
  }
  fire(event: string, ...args: unknown[]) {
    const handler = this.handlers.get(event) as ((...a: unknown[]) => void) | undefined;
    handler?.(...args);
  }
  record(event: string, payload: Record<string, unknown>) {
    this.emitted.push({ event, payload });
  }
  timeout() {
    return {
      emitWithAck: async (event: string, payload: Record<string, unknown>) => {
        this.record(event, payload);
        const answer = this.acks.shift();
        if (!answer) throw new Error("timeout");
        return answer(event, payload);
      },
    };
  }
  connect() {
    this.connectCalls += 1;
  }
  disconnect() {
    this.connected = false;
  }
  close() {
    this.closed = true;
  }
}

function setup(fetchImpl: typeof fetch = vi.fn()) {
  const socket = new FakeSocket();
  let options: Record<string, unknown> = {};
  const transport = new LiveTransport({
    messagingUrl: "http://m",
    fetch: fetchImpl,
    connect: (_url, opts) => {
      options = opts;
      return socket as unknown as Socket;
    },
  });
  const statuses: ConnectionStatus[] = [];
  const messages: Message[] = [];
  const unsubscribe = transport.subscribe({
    onConnection: (s) => statuses.push(s),
    onMessage: (m) => messages.push(m),
  });
  const online = () => {
    socket.connected = true;
    socket.fire("connect");
  };
  return { socket, transport, statuses, messages, unsubscribe, online, options: () => options };
}

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe("LiveTransport REST", () => {
  it("returns the body of a REST request", async () => {
    const fetchMock = vi.fn(() => json({ users: [{ id: USER }] }));
    const { transport } = setup(fetchMock);
    expect(await transport.listUsers()).toEqual([{ id: USER }]);
    const [path] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe("/api/users");
  });

  it("builds the history query and turns an error body into an AppError with fields", async () => {
    const fetchMock = vi.fn(() =>
      json({ error: { code: "VALIDATION", fields: { limit: "too_long" } } }, 400),
    );
    const { transport } = setup(fetchMock);
    const before = message(5).createdAt;
    await expect(transport.getHistory(ROOM, { before, limit: 30 })).rejects.toMatchObject({
      code: "VALIDATION",
      fields: { limit: "too_long" },
    });
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(
      `/api/rooms/${ROOM}/messages?before=${encodeURIComponent(before)}&limit=30`,
    );
  });

  it("goes unauthenticated when a REST call is rejected", async () => {
    const fetchMock = vi.fn(() => json({ error: { code: "UNAUTHENTICATED" } }, 401));
    const { transport, statuses } = setup(fetchMock);
    await expect(transport.listRooms()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(statuses.at(-1)).toBe("unauthenticated");
  });

  it("treats a 204 as success and a non-JSON failure as INTERNAL", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response("<html>", { status: 502 }));
    const { transport } = setup(fetchMock);
    await expect(transport.markRead(ROOM, message(3).createdAt)).resolves.toBeUndefined();
    await expect(transport.listRooms()).rejects.toMatchObject({ code: "INTERNAL" });
  });
});

describe("LiveTransport socket", () => {
  it("reports connecting, then online, and fetches a fresh token on every connection attempt", async () => {
    const fetchMock = vi.fn(() => json({ token: "t1", expiresAt: "x" }));
    const { socket, statuses, online, options } = setup(fetchMock);
    const auth = options().auth as (done: (data: Record<string, unknown>) => void) => void;
    const first = await new Promise<Record<string, unknown>>((resolve) => auth(resolve));
    await new Promise<Record<string, unknown>>((resolve) => auth(resolve));
    online();
    expect(first).toEqual({ token: "t1" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(statuses).toEqual(["connecting", "online"]);
    expect(socket.connectCalls).toBe(0);
  });

  it("goes unauthenticated when the session is gone or the server refuses the token", async () => {
    const fetchMock = vi.fn(() => json({ error: { code: "UNAUTHENTICATED" } }, 401));
    const { socket, statuses, options } = setup(fetchMock);
    const auth = options().auth as (done: (data: Record<string, unknown>) => void) => void;
    expect(await new Promise((resolve) => auth(resolve))).toEqual({});
    socket.fire("connect_error", new Error("UNAUTHENTICATED"));
    expect(statuses.at(-1)).toBe("unauthenticated");
  });

  it("keeps trying on other connection errors", () => {
    const { socket, statuses } = setup();
    socket.fire("connect_error", new Error("xhr poll error"));
    expect(statuses).toEqual(["connecting", "connecting"]);
  });

  it("reconnects by itself after the server closes the socket (expired token)", () => {
    const { socket, statuses, online } = setup();
    online();
    socket.connected = false;
    socket.fire("disconnect", "io server disconnect");
    expect(socket.connectCalls).toBe(1);
    expect(statuses.at(-1)).toBe("connecting");
    socket.fire("disconnect", "transport close");
    expect(socket.connectCalls).toBe(1);
  });

  it("passes live events on to listeners", () => {
    const { socket, messages } = setup();
    socket.fire("message:new", message(1));
    expect(messages).toEqual([message(1)]);
  });

  it("closes the socket when the last listener leaves, but not during a quick re-subscribe", async () => {
    const { socket, transport, unsubscribe } = setup();
    unsubscribe();
    const again = transport.subscribe({});
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(socket.closed).toBe(false);
    again();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(socket.closed).toBe(true);
  });
});

describe("LiveTransport sending", () => {
  it("sends the message and returns the ack", async () => {
    const { socket, transport, online } = setup();
    online();
    const ack = { clientMsgId: ROOM, id: USER, createdAt: message(4).createdAt };
    socket.acks.push(() => ({ ok: true, data: ack }));
    await expect(
      transport.sendMessage({ roomId: ROOM, text: "hi", clientMsgId: ROOM }),
    ).resolves.toEqual(ack);
    expect(socket.emitted[0]?.event).toBe("message:send");
    expect(socket.emitted[0]?.payload).toMatchObject({
      roomId: ROOM,
      text: "hi",
      clientMsgId: ROOM,
    });
  });

  it("fails at once when not connected, so the message shows as failed and can be retried", async () => {
    const { transport } = setup();
    await expect(
      transport.sendMessage({ roomId: ROOM, text: "x", clientMsgId: ROOM }),
    ).rejects.toThrow("not connected");
  });

  it("turns an error ack into an AppError and a missing ack into a plain error", async () => {
    const { socket, transport, online } = setup();
    online();
    socket.acks.push(() => ({ ok: false, error: { code: "RATE_LIMITED" } }));
    await expect(
      transport.sendMessage({ roomId: ROOM, text: "x", clientMsgId: ROOM }),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });
    await expect(
      transport.sendMessage({ roomId: ROOM, text: "x", clientMsgId: ROOM }),
    ).rejects.toThrow("timeout");
  });

  it("sends typing only while connected", () => {
    const { socket, transport, online } = setup();
    transport.sendTyping(ROOM);
    online();
    transport.sendTyping(ROOM);
    expect(socket.emitted.map((e) => e.event)).toEqual(["typing"]);
  });
});

describe("LiveTransport sync", () => {
  it("delivers missed messages in one request", async () => {
    const { socket, transport, messages, online } = setup();
    online();
    socket.acks.push(() => ({
      ok: true,
      data: { rooms: [{ roomId: ROOM, messages: [message(2), message(3)], hasMore: true }] },
    }));

    const cursor = { roomId: ROOM, lastMessageAt: message(1).createdAt };
    await transport.syncRooms([cursor]);

    expect(messages.map((m) => m.createdAt)).toEqual([message(2).createdAt, message(3).createdAt]);
    expect(socket.emitted.map((e) => e.payload.rooms)).toEqual([[cursor]]);
  });

  it("rejects when the server refuses, so the caller can ignore or retry", async () => {
    const { socket, transport, online } = setup();
    online();
    socket.acks.push(() => ({ ok: false, error: { code: "RATE_LIMITED" } }));
    await expect(
      transport.syncRooms([{ roomId: ROOM, lastMessageAt: message(0).createdAt }]),
    ).rejects.toMatchObject({
      code: "RATE_LIMITED",
    });
  });
});
