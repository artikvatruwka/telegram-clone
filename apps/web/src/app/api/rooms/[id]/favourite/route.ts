import { setFavouriteRequest } from "@chat/contracts";
import { roomsRepo } from "@chat/db";
import { noContent, readBody } from "../../../../../server/api";
import { getDb } from "../../../../../server/db";
import { withRoom } from "../../../../../server/session";

export const POST = withRoom(async (request, userId, roomId) => {
  const { isFavourite } = await readBody(request, setFavouriteRequest);
  await roomsRepo.setFavourite(getDb(), roomId, userId, isFavourite);
  return noContent();
});
