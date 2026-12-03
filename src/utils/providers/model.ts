import type { Config } from "@/types/config/config"
import type {
  AzureApiMode,
  DedicatedLLMProviderTypes,
  LLMProviderConfig,
} from "@/types/config/provider"
import { storage } from "#imports"
import {
  DEFAULT_AZURE_API_MODE,
  isDedicatedLLMProviderConfig,
  isOpenAICompatibleLLMProviderConfig,
  isOpenResponsesLLMProviderConfig,
} from "@/types/config/provider"
import { compactObject } from "@/types/utils"
import { getLLMProvidersConfig, getProviderConfigById } from "../config/helpers"
import { CONFIG_STORAGE_KEY } from "../constants/config"
import { getProviderHeadersWithOverride } from "./headers"
import { resolveModelId } from "./model-id"

type DedicatedProviderFactory = (options: Record<string, unknown>) => {
  languageModel: (modelId: string, settings?: Record<string, unknown>) => any
  chat?: (modelId: string) => any
}

const DEDICATED_PROVIDER_LOADERS: Record<
  DedicatedLLMProviderTypes,
  () => Promise<DedicatedProviderFactory>
> = {
  openai: async () => (await import("@ai-sdk/openai")).createOpenAI,
  azure: async () => (await import("@ai-sdk/azure")).createAzure,
  deepseek: async () => (await import("@ai-sdk/deepseek")).createDeepSeek,
  google: async () => (await import("@ai-sdk/google")).createGoogleGenerativeAI,
  anthropic: async () => (await import("@ai-sdk/anthropic")).createAnthropic,
  xai: async () => (await import("@ai-sdk/xai")).createXai,
  bedrock: async () => (await import("@ai-sdk/amazon-bedrock")).createAmazonBedrock,
  groq: async () => (await import("@ai-sdk/groq")).createGroq,
  deepinfra: async () => (await import("@ai-sdk/deepinfra")).createDeepInfra,
  mistral: async () => (await import("@ai-sdk/mistral")).createMistral,
  togetherai: async () => (await import("@ai-sdk/togetherai")).createTogetherAI,
  cohere: async () => (await import("@ai-sdk/cohere")).createCohere,
  fireworks: async () => (await import("@ai-sdk/fireworks")).createFireworks,
  cerebras: async () => (await import("@ai-sdk/cerebras")).createCerebras,
  replicate: async () => (await import("@ai-sdk/replicate")).createReplicate,
  perplexity: async () => (await import("@ai-sdk/perplexity")).createPerplexity,
  vercel: async () => (await import("@ai-sdk/vercel")).createVercel,
  ollama: async () => (await import("ai-sdk-ollama")).createOllama,
  alibaba: async () => (await import("@ai-sdk/alibaba")).createAlibaba,
  moonshotai: async () => (await import("@ai-sdk/moonshotai")).createMoonshotAI,
  huggingface: async () => (await import("@ai-sdk/huggingface")).createHuggingFace,
}

function getProviderSpecificSettings(providerConfig: LLMProviderConfig) {
  const settings =
    "providerSpecificSettings" in providerConfig
      ? compactObject(providerConfig.providerSpecificSettings ?? {})
      : {}

  if (providerConfig.provider !== "azure") {
    return settings
  }

  const { apiMode: _apiMode, ...azureSettings } = settings as Record<string, unknown>
  return azureSettings
}

function getAzureApiMode(providerConfig: LLMProviderConfig): AzureApiMode {
  if (providerConfig.provider !== "azure") {
    return DEFAULT_AZURE_API_MODE
  }

  const apiMode = (providerConfig.providerSpecificSettings as { apiMode?: unknown } | undefined)
    ?.apiMode
  return apiMode === "chat" ? "chat" : DEFAULT_AZURE_API_MODE
}

async function getLanguageModelById(providerId: string) {
  const config = await storage.getItem<Config>(`local:${CONFIG_STORAGE_KEY}`)
  if (!config) {
    throw new Error("Config not found")
  }

  const LLMProvidersConfig = getLLMProvidersConfig(config.providersConfig)
  const providerConfig = getProviderConfigById(LLMProvidersConfig, providerId)
  if (!providerConfig) {
    throw new Error(`Provider ${providerId} not found`)
  }

  const headers = getProviderHeadersWithOverride(providerConfig.provider, providerConfig.headers)
  const providerSpecificSettings = getProviderSpecificSettings(providerConfig)
  const modelId = resolveModelId(providerConfig.model)

  if (!modelId) {
    throw new Error("Model is undefined")
  }

  if (isOpenAICompatibleLLMProviderConfig(providerConfig)) {
    const { createOpenAICompatible } = await import("@ai-sdk/openai-compatible")
    const provider = createOpenAICompatible({
      name: providerConfig.provider,
      baseURL: providerConfig.baseURL,
      supportsStructuredOutputs: true,
      ...(providerConfig.apiKey && { apiKey: providerConfig.apiKey }),
      ...(headers && { headers }),
    })
    return provider.languageModel(modelId)
  }

  if (isOpenResponsesLLMProviderConfig(providerConfig)) {
    const { createOpenResponses } = await import("@ai-sdk/open-responses")
    const provider = createOpenResponses({
      name: providerConfig.provider,
      url: providerConfig.url,
      ...(providerConfig.apiKey && { apiKey: providerConfig.apiKey }),
      ...(headers && { headers }),
    })
    return provider.languageModel(modelId)
  }

  if (isDedicatedLLMProviderConfig(providerConfig)) {
    const createProvider = await DEDICATED_PROVIDER_LOADERS[providerConfig.provider]()
    const provider = createProvider({
      ...providerSpecificSettings,
      ...(providerConfig.baseURL && { baseURL: providerConfig.baseURL }),
      ...(providerConfig.apiKey && { apiKey: providerConfig.apiKey }),
      ...(headers && { headers }),
    })

    if (providerConfig.provider === "azure" && getAzureApiMode(providerConfig) === "chat") {
      return provider.chat!(modelId)
    }

    if (providerConfig.provider === "ollama") {
      return provider.languageModel(modelId, { think: false })
    }

    return provider.languageModel(modelId)
  }

  throw new Error(`Unsupported LLM provider: ${(providerConfig as { provider?: string }).provider}`)
}

export async function getModelById(providerId: string) {
  return getLanguageModelById(providerId)
}
