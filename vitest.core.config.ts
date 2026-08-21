import { defineConfig, mergeConfig } from "vitest/config"
import baseConfig from "./vitest.config.ts"
import { coreTestPatterns } from "./vitest.test-groups.ts"

export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      include: coreTestPatterns,
    },
  }),
)
