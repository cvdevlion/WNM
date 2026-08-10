import type { ProviderConfig } from "@/types/config/provider"
import { isAPIProviderConfig, isLLMProviderConfig } from "@/types/config/provider"

export type ProviderReadinessIssue =
  | "disabled"
  | "missing-api-key"
  | "missing-endpoint"
  | "invalid-endpoint"
  | "placeholder-endpoint"
  | "missing-model"

export function isValidProviderEndpoint(value: string | null | undefined): boolean {
  if (!value?.trim()) return false

  try {
    const url = new URL(value.trim())
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname)
  } catch {
    return false
  }
}

function isPlaceholderEndpoint(value: string): boolean {
  return value.includes("api.example.com")
}

/** Return the first local configuration problem that prevents a connection attempt. */
export function getProviderReadinessIssue(
  providerConfig: ProviderConfig | null | undefined,
): ProviderReadinessIssue | null {
  if (!providerConfig?.enabled) return "disabled"
  if (!isAPIProviderConfig(providerConfig)) return null

  const connectionURL = "url" in providerConfig ? providerConfig.url : providerConfig.baseURL

  if (providerConfig.provider === "ollama") {
    // The client falls back to the built-in localhost endpoint when this field is omitted.
    return connectionURL?.trim() && !isValidProviderEndpoint(connectionURL)
      ? "invalid-endpoint"
      : null
  }

  if (providerConfig.provider !== "deeplx" && !providerConfig.apiKey?.trim()) {
    return "missing-api-key"
  }

  const endpointIsRequired =
    providerConfig.provider === "openai-compatible" ||
    providerConfig.provider === "open-responses" ||
    providerConfig.provider === "deeplx"

  if (endpointIsRequired && !connectionURL?.trim()) return "missing-endpoint"
  if (connectionURL?.trim() && !isValidProviderEndpoint(connectionURL)) return "invalid-endpoint"
  if (endpointIsRequired && isPlaceholderEndpoint(connectionURL!)) return "placeholder-endpoint"

  if (isLLMProviderConfig(providerConfig)) {
    const { customModel, isCustomModel, model } = providerConfig.model
    const resolvedModel = isCustomModel ? customModel : model
    if (!resolvedModel?.trim()) return "missing-model"
  }

  return null
}

/** Whether a provider has enough local configuration to attempt a translation request. */
export function isProviderReady(providerConfig: ProviderConfig | null | undefined): boolean {
  return getProviderReadinessIssue(providerConfig) === null
}
