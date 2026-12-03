import { socketTokenResponse } from "@chat/contracts";
import { signSocketToken } from "@chat/contracts/token";
import { serverEnv } from "../../../server/env";
import { withUser } from "../../../server/session";

export const GET = withUser(async (_request, userId) => {
  const { JWT_PRIVATE_KEY, JWT_KID } = serverEnv();
  const result = await signSocketToken({ userId, privateKeyPem: JWT_PRIVATE_KEY, kid: JWT_KID });
  return Response.json(socketTokenResponse.parse(result), {
    headers: { "cache-control": "no-store" },
  });
});
