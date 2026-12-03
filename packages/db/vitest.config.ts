import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    globalSetup: ["./src/test/setup.ts"],
    fileParallelism: false,
    testTimeout: 15_000,
  },
});
