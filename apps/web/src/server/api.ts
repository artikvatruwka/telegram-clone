import { AppError, HTTP_STATUS, parseOrThrow, toApiError } from "@chat/contracts";
import type { z } from "zod";

export function withApiHandler<Context = unknown>(
  handler: (request: Request, context: Context) => Promise<Response> | Response,
) {
  return async (request: Request, context: Context): Promise<Response> => {
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof AppError) console.warn("request rejected", error.code);
      else console.error("unhandled error", error);
      const body = toApiError(error);
      return Response.json(body, {
        status: HTTP_STATUS[body.error.code],
        headers: { "cache-control": "no-store" },
      });
    }
  };
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError("VALIDATION", { _: "invalid" });
  }
}

export async function readBody<S extends z.ZodType>(request: Request, schema: S) {
  return parseOrThrow(schema, await readJson(request));
}

export function noContent() {
  return new Response(null, { status: 204 });
}
