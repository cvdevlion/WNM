import { defineConfig, mergeConfig } from "vitest/config"
import baseConfig from "./vitest.config.ts"
import { migrationTestPatterns } from "./vitest.test-groups.ts"

export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      include: migrationTestPatterns,
    },
  }),
)
