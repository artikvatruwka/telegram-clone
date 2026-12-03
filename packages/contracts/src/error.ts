import { z, type ZodError } from "zod";

export const ErrorCode = {
  VALIDATION: "VALIDATION",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL: "INTERNAL",
} as const;

const errorCodeSchema = z.enum(ErrorCode).meta({ id: "ErrorCode" });
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDATION: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

const apiErrorBodySchema = z
  .object({
    code: errorCodeSchema,
    fields: z
      .record(z.string(), z.string())
      .optional()
      .describe("Field name to short reason code, only for VALIDATION"),
  })
  .meta({ id: "ApiErrorBody" });

export const apiErrorSchema = z.object({ error: apiErrorBodySchema }).meta({ id: "ApiError" });

export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly fields?: Record<string, string>,
  ) {
    super(code);
    this.name = "AppError";
  }
}

export function zodFields(error: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    if (key in fields) continue;
    switch (issue.code) {
      case "too_small": {
        fields[key] = issue.minimum === 1 ? "required" : "too_short";
        break;
      }
      case "too_big": {
        fields[key] = "too_long";
        break;
      }
      case "invalid_format": {
        fields[key] = "invalid_format";
        break;
      }
      case "invalid_type": {
        fields[key] = "required";
        break;
      }
      default: {
        fields[key] = "invalid";
      }
    }
  }
  return fields;
}

export function parseOrThrow<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError("VALIDATION", zodFields(result.error));
  return result.data;
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof AppError) {
    return {
      error: {
        code: error.code,
        ...(error.fields ? { fields: error.fields } : {}),
      },
    };
  }
  return {
    error: { code: ErrorCode.INTERNAL },
  };
}
