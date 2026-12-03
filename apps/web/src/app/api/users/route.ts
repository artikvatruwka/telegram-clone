import { usersRepo } from "@chat/db";
import { getDb } from "../../../server/db";
import { withUser } from "../../../server/session";

export const GET = withUser(async (_request, userId) =>
  Response.json({ users: await usersRepo.listOthers(getDb(), userId) }),
);
