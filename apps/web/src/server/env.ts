import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_PRIVATE_KEY: z.string().min(1),
  JWT_KID: z.string().min(1).default("k1"),
});

export function serverEnv() {
  return schema.parse(process.env);
}
