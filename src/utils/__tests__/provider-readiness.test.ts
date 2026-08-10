import { describe, expect, it } from "vitest"
import { DEFAULT_PROVIDER_CONFIG } from "@/utils/constants/providers"
import {
  getProviderReadinessIssue,
  isProviderReady,
  isValidProviderEndpoint,
} from "@/utils/provider-readiness"

describe("isProviderReady", () => {
  it("accepts enabled built-in translation providers", () => {
    expect(
      isProviderReady({
        id: "built-in",
        name: "Microsoft Translate",
        provider: "microsoft-translate",
        enabled: true,
      }),
    ).toBe(true)
  })

  it("requires an API key for cloud LLM providers", () => {
    const provider = {
      ...structuredClone(DEFAULT_PROVIDER_CONFIG.deepseek),
      id: "deepseek",
      name: "DeepSeek",
    }

    expect(isProviderReady(provider)).toBe(false)
    expect(isProviderReady({ ...provider, apiKey: "secret" })).toBe(true)
  })

  it("requires a real endpoint and model for OpenAI-compatible providers", () => {
    const provider = {
      ...structuredClone(DEFAULT_PROVIDER_CONFIG["openai-compatible"]),
      id: "compatible",
      name: "Compatible",
      apiKey: "secret",
    }

    expect(isProviderReady(provider)).toBe(false)
    expect(
      isProviderReady({
        ...provider,
        baseURL: "https://llm.example.org/v1",
        model: { ...provider.model, customModel: "translation-model" },
      }),
    ).toBe(true)
  })

  it("rejects malformed and non-HTTP provider endpoints", () => {
    expect(isValidProviderEndpoint("https://localhost:11434/v1")).toBe(true)
    expect(isValidProviderEndpoint("ftp://example.com/v1")).toBe(false)
    expect(isValidProviderEndpoint("not a url")).toBe(false)

    const provider = {
      ...structuredClone(DEFAULT_PROVIDER_CONFIG["openai-compatible"]),
      id: "compatible",
      name: "Compatible",
      apiKey: "secret",
      baseURL: "ftp://example.com/v1",
      model: {
        ...DEFAULT_PROVIDER_CONFIG["openai-compatible"].model,
        customModel: "translation-model",
      },
    }
    expect(getProviderReadinessIssue(provider)).toBe("invalid-endpoint")
  })

  it("requires a real endpoint for Open Responses providers", () => {
    const provider = {
      ...structuredClone(DEFAULT_PROVIDER_CONFIG["open-responses"]),
      apiKey: "secret",
    }

    expect(getProviderReadinessIssue(provider)).toBe("placeholder-endpoint")
    expect(
      isProviderReady({
        ...provider,
        url: "https://llm.example.org/v1/responses",
        model: { ...provider.model, customModel: "translation-model" },
      }),
    ).toBe(true)
  })

  it("allows keyless DeepLX when its endpoint is valid", () => {
    expect(isProviderReady(structuredClone(DEFAULT_PROVIDER_CONFIG.deeplx))).toBe(true)
  })

  it("allows local Ollama without a cloud API key", () => {
    const provider = {
      ...structuredClone(DEFAULT_PROVIDER_CONFIG.ollama),
      id: "ollama",
      name: "Ollama",
    }

    expect(isProviderReady(provider)).toBe(true)
  })

  it("rejects disabled providers", () => {
    expect(
      isProviderReady({
        id: "built-in",
        name: "Microsoft Translate",
        provider: "microsoft-translate",
        enabled: false,
      }),
    ).toBe(false)
  })
})
