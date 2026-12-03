import { describe, expect, it } from "vitest";
import { configSchema } from "./config";

const base = {
  DATABASE_URL: "postgres://x",
  JWT_PUBLIC_KEYS: '{"k1":"pem"}',
  WEB_ORIGIN: "http://localhost:3000",
};

describe("config", () => {
  it("fills in defaults and parses keys", () => {
    const config = configSchema.parse(base);
    expect(config.PORT).toBe(4000);
    expect(config.SEND_LIMIT_PER_MINUTE).toBe(120);
    expect(config.JWT_PUBLIC_KEYS).toEqual({ k1: "pem" });
  });

  it("reads a limit override", () => {
    expect(configSchema.parse({ ...base, SEND_LIMIT_PER_MINUTE: "5" }).SEND_LIMIT_PER_MINUTE).toBe(
      5,
    );
  });

  it("rejects an empty key set, a missing origin and a bad limit", () => {
    expect(() => configSchema.parse({ ...base, JWT_PUBLIC_KEYS: "{}" })).toThrow();
    expect(() => configSchema.parse({ ...base, WEB_ORIGIN: undefined })).toThrow();
    expect(() => configSchema.parse({ ...base, SEND_LIMIT_PER_MINUTE: "0" })).toThrow();
  });
});
