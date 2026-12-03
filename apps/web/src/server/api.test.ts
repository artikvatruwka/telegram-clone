import { AppError } from "@chat/contracts";
import { describe, expect, it } from "vitest";
import { withApiHandler } from "./api";

const request = () => new Request("http://x/api");

describe("withApiHandler", () => {
  it("passes the response through", async () => {
    const handler = withApiHandler(() => Response.json({ ok: true }));
    const response = await handler(request(), undefined);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("turns an AppError into the status and the error body", async () => {
    const handler = withApiHandler(() => {
      throw new AppError("FORBIDDEN");
    });
    const response = await handler(request(), undefined);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: { code: "FORBIDDEN" } });
  });

  it("returns a generic INTERNAL body for anything else and leaks nothing", async () => {
    const handler = withApiHandler(() => {
      throw new Error("password authentication failed for user chat");
    });
    const response = await handler(request(), undefined);
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.code).toBe("INTERNAL");
    expect(text).not.toContain("password");
  });
});
