import { historyQuery, parseOrThrow } from "@chat/contracts";
import { messagesRepo } from "@chat/db";
import { getDb } from "../../../../../server/db";
import { withRoom } from "../../../../../server/session";

export const GET = withRoom(async (request, userId, roomId) => {
  const query = parseOrThrow(historyQuery, Object.fromEntries(new URL(request.url).searchParams));
  const page = await messagesRepo.listHistory(getDb(), roomId, userId, {
    limit: query.limit,
    ...(query.before === undefined ? {} : { before: new Date(query.before) }),
  });
  return Response.json(page);
});
