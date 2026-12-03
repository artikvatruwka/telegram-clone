import { hashPassword, verifyPassword, type UserRow } from "@chat/db";
import { z } from "zod";

const credentials = z.object({
  username: z.string().trim().min(1).max(50),
  password: z.string().min(1).max(200),
});

type LoginUser = { id: string; username: string; displayName: string };
export type FindUser = (
  username: string,
) => Promise<Pick<UserRow, "id" | "username" | "displayName" | "passwordHash"> | null>;

const decoyHash = hashPassword(crypto.randomUUID());

export async function verifyLogin(input: unknown, findUser: FindUser): Promise<LoginUser | null> {
  const parsed = credentials.safeParse(input);
  if (!parsed.success) return null;
  const user = await findUser(parsed.data.username.toLowerCase());
  const matches = await verifyPassword(
    parsed.data.password,
    user?.passwordHash ?? (await decoyHash),
  );
  if (user === null) return null;
  const { passwordHash } = user;
  if (passwordHash === null || passwordHash === "" || !matches) return null;
  return { id: user.id, username: user.username, displayName: user.displayName };
}
