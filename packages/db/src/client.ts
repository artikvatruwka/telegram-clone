import { sql as rawSql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type DbOrTx = Db | Tx;

export function createDb(url: string, options: { max?: number } = {}) {
  const sql = postgres(url, { max: options.max ?? 10 });
  const db: Db = drizzle(sql, { schema });
  return {
    db,
    listen: (channel: string, onNotify: (payload: string) => void) => sql.listen(channel, onNotify),
    close: () => sql.end({ timeout: 5 }),
  };
}

export async function ping(db: Db): Promise<void> {
  await db.execute(rawSql`select 1`);
}
