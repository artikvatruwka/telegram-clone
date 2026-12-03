import { z } from "zod";

const publicKeysSchema = z
  .string()
  .transform((value) => JSON.parse(value) as unknown)
  .pipe(z.record(z.string(), z.string()).refine((keys) => Object.keys(keys).length > 0));

export const configSchema = z.object({
  PORT: z.coerce.number().int().min(0).default(4000),
  DATABASE_URL: z.string().min(1),
  JWT_PUBLIC_KEYS: publicKeysSchema,
  WEB_ORIGIN: z.url(),
  SEND_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(120),
});
