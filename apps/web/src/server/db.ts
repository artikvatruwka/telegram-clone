import { createDb, type Db } from "@chat/db";
import { serverEnv } from "./env";

const globalForDb = globalThis as typeof globalThis & { __chatDb?: Db };

export function getDb(): Db {
  globalForDb.__chatDb ??= createDb(serverEnv().DATABASE_URL, { max: 5 }).db;
  return globalForDb.__chatDb;
}
