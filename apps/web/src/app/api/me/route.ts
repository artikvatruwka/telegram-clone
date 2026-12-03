import { AppError } from "@chat/contracts";
import { toUser, usersRepo } from "@chat/db";
import { getDb } from "../../../server/db";
import { withUser } from "../../../server/session";

export const GET = withUser(async (_request, userId) => {
  const user = await usersRepo.findById(getDb(), userId);
  if (!user) throw new AppError("UNAUTHENTICATED");
  return Response.json(toUser(user));
});
