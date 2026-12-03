import { AppError } from "@chat/contracts";

const ERROR_TEXT: Record<string, string> = {
  VALIDATION: "Some of the data is not valid.",
  UNAUTHENTICATED: "Please sign in again.",
  FORBIDDEN: "You are not allowed to do that.",
  NOT_FOUND: "We could not find that.",
  CONFLICT: "That conflicts with the current state. Please try again.",
  RATE_LIMITED: "You are doing that too fast. Wait a moment.",
  INTERNAL: "Something went wrong on our side. Please try again.",
};

export function errorText(error: unknown): string {
  if (error instanceof AppError) return ERROR_TEXT[error.code] ?? "Something went wrong.";
  return error instanceof Error
    ? "Cannot reach the server. Check your connection."
    : "Something went wrong.";
}
