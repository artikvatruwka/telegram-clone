import { AppError, parseOrThrow, roomIdParams } from "@chat/contracts";
import { auth } from "../auth/options";
import { withApiHandler } from "./api";

async function requireUserId(): Promise<string> {
  const session = await auth();
  const id = session?.user.id;
  if (id === undefined || id === "") throw new AppError("UNAUTHENTICATED");
  return id;
}

type RoomContext = { params: Promise<{ id: string }> };

export function withUser(handler: (request: Request, userId: string) => Promise<Response>) {
  return withApiHandler(async (request) => handler(request, await requireUserId()));
}

export function withRoom(
  handler: (request: Request, userId: string, roomId: string) => Promise<Response>,
) {
  return withApiHandler(async (request, context: RoomContext) => {
    const userId = await requireUserId();
    const { id } = parseOrThrow(roomIdParams, await context.params);
    return handler(request, userId, id);
  });
}
