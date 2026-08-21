export const migrationTestPatterns = [
  "src/utils/config/__tests__/init.test.ts",
  "src/utils/config/__tests__/migration.test.ts",
  "src/utils/config/__tests__/migration-scripts/**/*.test.ts",
]

// This is intentionally explicit: these tests cover the maintained release
// surface and must stay fast enough to gate every commit. Everything else is
// still runnable in the legacy group until the product-slimming phase decides
// whether to migrate or remove it.
export const coreTestPatterns = [
  "src/entrypoints/background/__tests__/context-menu.test.ts",
  "src/entrypoints/background/__tests__/translation-queues.test.ts",
  "src/entrypoints/host.content/reading-control/__tests__/reading-control-position.test.ts",
  "src/entrypoints/options/components/__tests__/config-semantics.test.tsx",
  "src/entrypoints/options/pages/preference/appearance-and-language/theme-preset-select.test.tsx",
  "src/entrypoints/options/pages/translation/__tests__/translation-sections.test.tsx",
  "src/entrypoints/selection.content/input-translation/__tests__/input-translation-safety.test.ts",
  "src/types/config/__tests__/translation-font-family.test.ts",
  "src/utils/__tests__/provider-readiness.test.ts",
]
