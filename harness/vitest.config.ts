import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["harness/__tests__/**/*.test.ts"],
    fileParallelism: false,
  },
});

