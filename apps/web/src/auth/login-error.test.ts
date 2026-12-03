import { describe, expect, it } from "vitest";
import { toLoginError } from "./login-error";

describe("toLoginError", () => {
  it("maps what Auth.js returns to a login error", () => {
    expect(toLoginError("CredentialsSignin")).toBe("credentials");
  });
  it("treats everything else, including no code, as an internal error", () => {
    expect(toLoginError("internal")).toBe("internal");
    expect(toLoginError("connect ECONNREFUSED 127.0.0.1:5432")).toBe("internal");
    expect(toLoginError(undefined)).toBe("internal");
    expect(toLoginError(null)).toBe("internal");
  });
});
