import { generateKeyPairSync } from "node:crypto";
import { SignJWT, importPKCS8 } from "jose";
import { describe, expect, it } from "vitest";
import { AppError } from "./error";
import {
  SOCKET_TOKEN_AUDIENCE,
  SOCKET_TOKEN_ISSUER,
  SOCKET_TOKEN_TTL_SECONDS,
  signSocketToken,
  verifySocketToken,
} from "./token";

const pair = () =>
  generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

const k1 = pair();
const k2 = pair();
const USER = "0198a3b4-7c5d-7a11-8b2e-000000000001";
const NOW = Date.UTC(2026, 0, 1, 12, 0, 0);
const publicKeys = { k1: k1.publicKey, k2: k2.publicKey };

const sign = (overrides: Partial<Parameters<typeof signSocketToken>[0]> = {}) =>
  signSocketToken({
    userId: USER,
    privateKeyPem: k1.privateKey,
    kid: "k1",
    now: NOW,
    ...overrides,
  });

describe("socket token", () => {
  it("verifies with the public key and returns the user", async () => {
    const { token } = await sign();
    await expect(verifySocketToken(token, publicKeys, NOW + 1000)).resolves.toEqual({
      userId: USER,
      expiresAt: NOW + SOCKET_TOKEN_TTL_SECONDS * 1000,
    });
  });

  it("expires after 15 minutes and says when", async () => {
    const { token, expiresAt } = await sign();
    expect(new Date(expiresAt).getTime()).toBe(NOW + SOCKET_TOKEN_TTL_SECONDS * 1000);
    await expect(verifySocketToken(token, publicKeys, NOW + 14 * 60_000)).resolves.toBeTruthy();
    await expect(verifySocketToken(token, publicKeys, NOW + 16 * 60_000)).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });
  });

  it("accepts the private key with escaped newlines, as stored in .env", async () => {
    const { token } = await sign({ privateKeyPem: k1.privateKey.trim().replaceAll("\n", "\\n") });
    await expect(verifySocketToken(token, publicKeys, NOW)).resolves.toBeTruthy();
  });

  it("supports key rotation: both kids verify, a removed kid does not", async () => {
    const old = await sign();
    const fresh = await sign({ privateKeyPem: k2.privateKey, kid: "k2" });
    await expect(verifySocketToken(old.token, publicKeys, NOW)).resolves.toBeTruthy();
    await expect(verifySocketToken(fresh.token, publicKeys, NOW)).resolves.toBeTruthy();
    await expect(verifySocketToken(old.token, { k2: k2.publicKey }, NOW)).rejects.toBeInstanceOf(
      AppError,
    );
  });

  it("rejects a token signed by a different key under the same kid", async () => {
    const forged = await sign({ privateKeyPem: k2.privateKey });
    await expect(verifySocketToken(forged.token, publicKeys, NOW)).rejects.toBeInstanceOf(AppError);
  });

  it("rejects a tampered token", async () => {
    const { token } = await sign();
    const [head, payload, signature] = token.split(".");
    const other = Buffer.from(
      JSON.stringify({ sub: "0198a3b4-7c5d-7a11-8b2e-000000000002" }),
    ).toString("base64url");
    expect(payload).not.toBe(other);
    await expect(
      verifySocketToken(`${head}.${other}.${signature}`, publicKeys, NOW),
    ).rejects.toBeInstanceOf(AppError);
  });

  it("rejects the wrong audience, wrong issuer and a missing or bad subject", async () => {
    const key = await importPKCS8(k1.privateKey, "RS256");
    const make = (audience: string, issuer: string, subject: string) =>
      new SignJWT({})
        .setProtectedHeader({ alg: "RS256", kid: "k1" })
        .setSubject(subject)
        .setIssuer(issuer)
        .setAudience(audience)
        .setIssuedAt(NOW / 1000)
        .setExpirationTime(NOW / 1000 + 600)
        .sign(key);
    await expect(
      verifySocketToken(await make("other", SOCKET_TOKEN_ISSUER, USER), publicKeys, NOW),
    ).rejects.toThrow();
    await expect(
      verifySocketToken(await make(SOCKET_TOKEN_AUDIENCE, "other", USER), publicKeys, NOW),
    ).rejects.toThrow();
    await expect(
      verifySocketToken(
        await make(SOCKET_TOKEN_AUDIENCE, SOCKET_TOKEN_ISSUER, "alice"),
        publicKeys,
        NOW,
      ),
    ).rejects.toThrow();
  });

  it("rejects an HS256 token signed with the public key (algorithm confusion) and unsigned tokens", async () => {
    const secret = new TextEncoder().encode(k1.publicKey);
    const hs = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256", kid: "k1" })
      .setSubject(USER)
      .setIssuer(SOCKET_TOKEN_ISSUER)
      .setAudience(SOCKET_TOKEN_AUDIENCE)
      .setExpirationTime(NOW / 1000 + 600)
      .sign(secret);
    await expect(verifySocketToken(hs, publicKeys, NOW)).rejects.toBeInstanceOf(AppError);
    const header = Buffer.from(JSON.stringify({ alg: "none", kid: "k1" })).toString("base64url");
    const body = Buffer.from(
      JSON.stringify({
        sub: USER,
        iss: SOCKET_TOKEN_ISSUER,
        aud: SOCKET_TOKEN_AUDIENCE,
        exp: NOW / 1000 + 600,
      }),
    ).toString("base64url");
    await expect(verifySocketToken(`${header}.${body}.`, publicKeys, NOW)).rejects.toBeInstanceOf(
      AppError,
    );
  });

  it("rejects garbage and an unknown kid", async () => {
    await expect(verifySocketToken("not-a-token", publicKeys, NOW)).rejects.toBeInstanceOf(
      AppError,
    );
    const { token } = await sign({ kid: "missing" });
    await expect(verifySocketToken(token, publicKeys, NOW)).rejects.toBeInstanceOf(AppError);
  });
});
