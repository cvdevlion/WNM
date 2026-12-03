import { afterEach, describe, expect, it, vi } from "vitest"

describe("DEFAULT_CONFIG", () => {
  const originalCrypto = globalThis.crypto

  afterEach(() => {
    Object.defineProperty(globalThis, "crypto", {
      configurable: true,
      value: originalCrypto,
    })
    vi.resetModules()
  })

  it("seeds default translation providers and the default LLM providers in the default providers config", async () => {
    const { DEFAULT_CONFIG } = await import("../config")
    const { configSchema } = await import("@/types/config/config")

    const parseResult = configSchema.safeParse(DEFAULT_CONFIG)
    if (!parseResult.success) {
      console.error(parseResult.error.issues)
    }

    expect(parseResult.success).toBe(true)
    expect(DEFAULT_CONFIG.providersConfig.map((provider) => provider.id)).toEqual([
      "microsoft-translate-default",
      "google-translate-default",
      "openai-default",
      "deepseek-default",
      "atlascloud-default",
    ])
    expect(DEFAULT_CONFIG.translate.providerId).toBe("microsoft-translate-default")
    expect(DEFAULT_CONFIG.selectionToolbar.features.translate.providerId).toBe(
      "microsoft-translate-default",
    )
    expect(DEFAULT_CONFIG.inputTranslation.providerId).toBe("microsoft-translate-default")
    expect(DEFAULT_CONFIG.inputTranslation).toEqual(
      expect.objectContaining({
        fromLang: "sourceCode",
        toLang: "targetCode",
      }),
    )
    expect(DEFAULT_CONFIG.translate.translationNodeStyle.color).toBe("#176e69")
    expect(DEFAULT_CONFIG.translate.readingControl.enabled).toBe(true)
  })

  it("defaults fresh hover translation off", async () => {
    const { DEFAULT_CONFIG } = await import("../config")

    expect(DEFAULT_CONFIG.translate.node.forceRetranslation).toBe(false)
  })

  it("keeps pre-v090 config parseable until the background migration runs", async () => {
    const { DEFAULT_CONFIG } = await import("../config")
    const { configSchema } = await import("@/types/config/config")
    const legacyConfig = structuredClone(DEFAULT_CONFIG)
    const legacyNode = legacyConfig.translate.node as Partial<typeof legacyConfig.translate.node>

    delete legacyNode.forceRetranslation
    legacyConfig.language.targetCode = "jpn"

    const result = configSchema.safeParse(legacyConfig)

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data.translate.node.forceRetranslation).toBe(false)
    expect(result.data.language.targetCode).toBe("jpn")
  })

  it("rebuilds schema-valid default config for persistence", async () => {
    const { buildFreshDefaultConfig, DEFAULT_CONFIG } = await import("../config")
    const { configSchema } = await import("@/types/config/config")

    const config = buildFreshDefaultConfig()

    expect(config).not.toBe(DEFAULT_CONFIG)
    expect(configSchema.safeParse(config).success).toBe(true)
  })
})
