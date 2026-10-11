import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/security/**/*.test.ts"],
    setupFiles: ["tests/security/helpers/vitest-setup.ts"],
    testTimeout: 30_000,
    fileParallelism: false,
  },
})
