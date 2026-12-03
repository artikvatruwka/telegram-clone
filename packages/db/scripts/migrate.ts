import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb } from "../src/client";

const url = process.env.DATABASE_URL;
if (url === undefined || url === "") throw new Error("DATABASE_URL is not set");

const { db, close } = createDb(url, { max: 1 });
await migrate(db, {
  migrationsFolder: resolve(dirname(fileURLToPath(import.meta.url)), "../drizzle"),
});
await close();
console.log("migrations applied");
