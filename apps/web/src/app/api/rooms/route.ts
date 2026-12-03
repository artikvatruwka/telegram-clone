import { createRoomRequest } from "@chat/contracts";
import { roomsRepo } from "@chat/db";
import { readBody } from "../../../server/api";
import { getDb } from "../../../server/db";
import { withUser } from "../../../server/session";

export const GET = withUser(async (_request, userId) =>
  Response.json({ rooms: await roomsRepo.listForUser(getDb(), userId) }),
);

export const POST = withUser(async (request, userId) => {
  const body = await readBody(request, createRoomRequest);
  const result = await roomsRepo.createRoom(getDb(), userId, body.memberIds, body.title);
  return Response.json(result, { status: result.created ? 201 : 200 });
});
