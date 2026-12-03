import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb } from "../client";
import { usersRepo } from "../index";

export const TEST_DATABASE_URL =
  process.env.DATABASE_URL_TEST ?? "postgres://chat:chat@localhost:5433/chat_test";

export default async function setup() {
  const { db, close } = createDb(TEST_DATABASE_URL, { max: 1 });
  await migrate(db, {
    migrationsFolder: resolve(dirname(fileURLToPath(import.meta.url)), "../../drizzle"),
  });
  await close();
}

export function setupTestDb() {
  const { db, close, listen } = createDb(TEST_DATABASE_URL, { max: 20 });
  const reset = () => db.execute(sql`truncate users, rooms, room_members, messages cascade`);
  const makeUser = (username: string) =>
    usersRepo.create(db, { username, displayName: username.toUpperCase() });
  const msg = (text = "hello") => ({ clientMsgId: randomUUID(), text });
  return { db, close, listen, reset, makeUser, msg };
}
