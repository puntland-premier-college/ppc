import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { defineConfig } from "vitest/config"

const root = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      "@": root,
    },
  },
  test: {
    environment: "node",
    include: [
      "tests/security/**/*.test.ts",
      "tests/auth/**/*.test.ts",
      "tests/assignments/**/*.test.ts",
      "tests/timezone/**/*.test.ts",
    ],
    setupFiles: ["tests/security/helpers/vitest-setup.ts"],
    testTimeout: 30_000,
    fileParallelism: false,
  },
})
