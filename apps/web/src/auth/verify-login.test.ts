import { hashPassword } from "@chat/db";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { verifyLogin, type FindUser } from "./verify-login";

const ID = "0198a3b4-7c5d-7a11-8b2e-000000000001";
let hash: string;

beforeAll(async () => {
  hash = await hashPassword("correct horse");
});

const store = (passwordHash: string | null): FindUser =>
  vi.fn(async (username: string) =>
    username === "alice"
      ? { id: ID, username: "alice", displayName: "Alice Johnson", passwordHash }
      : null,
  );

describe("verifyLogin", () => {
  it("returns the user for the right password", async () => {
    await expect(
      verifyLogin({ username: "alice", password: "correct horse" }, store(hash)),
    ).resolves.toEqual({
      id: ID,
      username: "alice",
      displayName: "Alice Johnson",
    });
  });

  it("looks the user up in lower case and ignores surrounding spaces", async () => {
    const find = store(hash);
    await expect(
      verifyLogin({ username: "  ALICE ", password: "correct horse" }, find),
    ).resolves.not.toBeNull();
    expect(find).toHaveBeenCalledWith("alice");
  });

  it("rejects a wrong password, an unknown user and a user without a password (the bot)", async () => {
    expect(await verifyLogin({ username: "alice", password: "wrong" }, store(hash))).toBeNull();
    expect(
      await verifyLogin({ username: "nobody", password: "correct horse" }, store(hash)),
    ).toBeNull();
    expect(await verifyLogin({ username: "alice", password: "anything" }, store(null))).toBeNull();
  });

  it("rejects missing, empty and oversize input before touching the database", async () => {
    const find = store(hash);
    for (const input of [
      undefined,
      {},
      { username: "", password: "x" },
      { username: "alice", password: "" },
      { username: "alice", password: "x".repeat(201) },
      { username: 1, password: 2 },
    ]) {
      expect(await verifyLogin(input, find)).toBeNull();
    }
    expect(find).not.toHaveBeenCalled();
  });
});
