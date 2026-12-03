import { generateKeyPairSync } from "node:crypto";
import { verifySocketToken } from "@chat/contracts/token";
import { beforeEach, describe, expect, it, vi } from "vitest";

const USER = "0198a3b4-7c5d-7a11-8b2e-000000000001";
const keys = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

vi.stubEnv("DATABASE_URL", "postgres://unused");
vi.stubEnv("JWT_PRIVATE_KEY", keys.privateKey.trim().replaceAll("\n", "\\n"));
vi.stubEnv("JWT_KID", "k1");

const auth = vi.fn();
vi.mock("../../../auth/options", () => ({ auth: () => auth() }));

const { GET } = await import("./route");
const call = (headers: Record<string, string> = {}) =>
  GET(new Request("http://x/api/socket-token", { headers }), undefined);

beforeEach(() => auth.mockReset());

describe("GET /api/socket-token", () => {
  it("answers 401 with the error body when nobody is signed in", async () => {
    auth.mockResolvedValue(null);
    const response = await call();
    const body = (await response.json()) as { error: { code: string } };
    expect(response.status).toBe(401);
    expect(body.error.code).toBe("UNAUTHENTICATED");
  });

  it("returns a token for the signed-in user that the messaging service can verify", async () => {
    auth.mockResolvedValue({ user: { id: USER } });
    const response = await call();
    const body = (await response.json()) as { token: string; expiresAt: string };
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(verifySocketToken(body.token, { k1: keys.publicKey })).resolves.toMatchObject({
      userId: USER,
    });
    const minutes = (new Date(body.expiresAt).getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14);
    expect(minutes).toBeLessThanOrEqual(15);
  });

  it("does not issue a token for a session without a user id", async () => {
    auth.mockResolvedValue({ user: {} });
    expect((await call()).status).toBe(401);
  });
});
