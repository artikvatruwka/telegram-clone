import { markReadRequest } from "@chat/contracts";
import { roomsRepo } from "@chat/db";
import { noContent, readBody } from "../../../../../server/api";
import { getDb } from "../../../../../server/db";
import { withRoom } from "../../../../../server/session";

export const POST = withRoom(async (request, userId, roomId) => {
  const { readAt } = await readBody(request, markReadRequest);
  await roomsRepo.markRead(getDb(), roomId, userId, new Date(readAt));
  return noContent();
});
