import { defineConfig, mergeConfig } from "vitest/config"
import baseConfig from "./vitest.config.ts"
import { coreTestPatterns, migrationTestPatterns } from "./vitest.test-groups.ts"

export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      exclude: [...coreTestPatterns, ...migrationTestPatterns],
    },
  }),
)
