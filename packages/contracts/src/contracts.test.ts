import { describe, expect, it } from "vitest";
import {
  AppError,
  ErrorCode,
  HTTP_STATUS,
  type ClientToServerEvents,
  type ServerToClientEvents,
  MESSAGE_MAX_LENGTH,
  apiErrorSchema,
  createRoomRequest,
  events,
  historyQuery,
  messageText,
  toApiError,
  zodFields,
} from "./index";
import { buildOpenApiDocument, renderSocketDocs } from "./docs";

const uuid = "0198a3b4-7c5d-7a11-8b2e-4f6a9c1d2e3f";

describe("messageText", () => {
  it("trims, normalises to NFC and strips control characters", () => {
    expect(messageText.parse("  hi\u0000 there\u0007  ")).toBe("hi there");
    expect(messageText.parse("é")).toBe("é");
  });

  it("keeps newlines, tabs and markup as typed", () => {
    expect(messageText.parse("a\n\tb <b>x</b>")).toBe("a\n\tb <b>x</b>");
  });

  it("rejects empty and whitespace-only text", () => {
    expect(messageText.safeParse("").success).toBe(false);
    expect(messageText.safeParse(" \n\t ").success).toBe(false);
    expect(messageText.safeParse("\u0000\u0001").success).toBe(false);
  });

  it("accepts exactly the max length and rejects one more", () => {
    expect(messageText.safeParse("a".repeat(MESSAGE_MAX_LENGTH)).success).toBe(true);
    expect(messageText.safeParse("a".repeat(MESSAGE_MAX_LENGTH + 1)).success).toBe(false);
  });
});

describe("error format", () => {
  it("maps zod issues to short field codes", () => {
    const result = events.clientToServer["message:send"].payload.safeParse({
      roomId: "nope",
      text: "",
      clientMsgId: uuid,
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(zodFields(result.error)).toEqual({ roomId: "invalid_format", text: "required" });
  });

  it("reports too long text", () => {
    const result = messageText.safeParse("a".repeat(MESSAGE_MAX_LENGTH + 1));
    if (result.success) throw new Error("expected failure");
    expect(zodFields(result.error)).toEqual({ _: "too_long" });
  });

  it("builds a valid body for AppError and hides details of unknown errors", () => {
    const known = toApiError(new AppError(ErrorCode.FORBIDDEN));
    expect(apiErrorSchema.parse(known).error.code).toBe("FORBIDDEN");
    expect(known.error).toEqual({ code: "FORBIDDEN" });

    const unknown = toApiError(new Error("db password is hunter2"));
    expect(unknown.error.code).toBe("INTERNAL");
    expect(JSON.stringify(unknown)).not.toContain("hunter2");
  });

  it("has an HTTP status for every code", () => {
    for (const code of Object.values(ErrorCode)) expect(HTTP_STATUS[code]).toBeGreaterThan(0);
  });
});

describe("request schemas", () => {
  it("validates and limits history query values", () => {
    const before = "2026-12-03T10:00:00.000Z";
    expect(historyQuery.parse({})).toEqual({ limit: 30 });
    expect(historyQuery.parse({ before, limit: "50" })).toEqual({
      before,
      limit: 50,
    });
    expect(historyQuery.safeParse({ limit: "51" }).success).toBe(false);
    expect(historyQuery.safeParse({ before: "0" }).success).toBe(false);
  });

  it("needs at least one member to create a room", () => {
    expect(createRoomRequest.safeParse({ memberIds: [] }).success).toBe(false);
    expect(createRoomRequest.safeParse({ memberIds: [uuid] }).success).toBe(true);
  });

  it("limits the sync payload", () => {
    const rooms = Array.from({ length: 201 }, () => ({
      roomId: uuid,
      lastMessageAt: "1970-01-01T00:00:00.000Z",
    }));
    expect(events.clientToServer["room:sync"].payload.safeParse({ rooms }).success).toBe(false);
  });
});

describe("generated docs", () => {
  it("lists every REST path and uses the shared error body", () => {
    const doc = buildOpenApiDocument();
    expect(Object.keys(doc.paths ?? {}).sort()).toEqual([
      "/api/me",
      "/api/rooms",
      "/api/rooms/{id}/favourite",
      "/api/rooms/{id}/messages",
      "/api/rooms/{id}/read",
      "/api/socket-token",
      "/api/users",
    ]);
    expect(doc.components?.schemas).toHaveProperty("ApiError");
    expect(doc.components?.schemas).toHaveProperty("Room");
  });

  it("is deterministic", () => {
    expect(JSON.stringify(buildOpenApiDocument())).toBe(JSON.stringify(buildOpenApiDocument()));
  });

  it("documents every socket event", () => {
    const md = renderSocketDocs();
    for (const name of ["message:send", "room:sync", "message:new", "room:added", "auth:expired"]) {
      expect(md).toContain(`\`${name}\``);
    }
  });
});

describe("socket event types", () => {
  it("are derived from the single events object", () => {
    const send: ClientToServerEvents["message:send"] = (payload, ack) => {
      const { roomId } = payload;
      ack({ ok: true, data: { clientMsgId: uuid, id: uuid, createdAt: roomId } });
    };
    const authExpired: ServerToClientEvents["auth:expired"] = () => undefined;
    expect([typeof send, typeof authExpired]).toEqual(["function", "function"]);
  });
});
