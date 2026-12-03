import type { User } from "@chat/contracts";
import { and, asc, eq, ne } from "drizzle-orm";
import type { DbOrTx } from "../client";
import { first, toUser } from "../mappers";
import { insertUser, users } from "../schema";

export type UserRow = typeof users.$inferSelect;

export async function create(
  db: DbOrTx,
  input: { username: string; displayName: string; passwordHash?: string | null; isBot?: boolean },
): Promise<UserRow> {
  return first(await db.insert(users).values(insertUser.parse(input)).returning());
}

export async function findByUsername(db: DbOrTx, username: string): Promise<UserRow | null> {
  const [row] = await db.select().from(users).where(eq(users.username, username)).limit(1);
  return row ?? null;
}

export async function findById(db: DbOrTx, id: string): Promise<UserRow | null> {
  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return row ?? null;
}

export async function setPasswordHash(db: DbOrTx, id: string, passwordHash: string): Promise<void> {
  await db.update(users).set({ passwordHash }).where(eq(users.id, id));
}

export async function listOthers(db: DbOrTx, exceptUserId: string): Promise<User[]> {
  const rows = await db
    .select()
    .from(users)
    .where(and(ne(users.id, exceptUserId), eq(users.isBot, false)))
    .orderBy(asc(users.displayName));
  return rows.map(toUser);
}
