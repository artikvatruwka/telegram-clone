export type LoginError = "required" | "credentials" | "internal";

export function toLoginError(code: string | null | undefined): LoginError {
  if (code === "CredentialsSignin") return "credentials";
  return "internal";
}
