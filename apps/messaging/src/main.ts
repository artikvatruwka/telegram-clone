import { createDb } from "@chat/db";
import { configSchema } from "./config";
import { createMessagingServer } from "./server";

const config = configSchema.parse(process.env);

process.on("uncaughtException", (error) => {
  console.error("uncaught exception", error);
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  console.error("unhandled rejection", reason);
  process.exit(1);
});

const database = createDb(config.DATABASE_URL, { max: 10 });
const server = await createMessagingServer({
  db: database.db,
  listen: database.listen,
  publicKeys: config.JWT_PUBLIC_KEYS,
  webOrigin: config.WEB_ORIGIN,
  sendLimitPerMinute: config.SEND_LIMIT_PER_MINUTE,
});

server.httpServer.listen(config.PORT, () => {
  process.stdout.write(`messaging service listening on port ${config.PORT}\n`);
});

async function shutdown(signal: string) {
  process.stdout.write(`shutting down (${signal})\n`);
  await server.close();
  await database.close();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
