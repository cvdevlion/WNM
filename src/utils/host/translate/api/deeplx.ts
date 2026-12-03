import type { LangCodeISO6391 } from "@/types/languages"
import type { ProviderConfig } from "@/types/config/provider"
import type { TranslationTextFormat } from "@/types/config/translate"
import { DEFAULT_PROVIDER_CONFIG } from "@/utils/constants/providers"
import { attachRequestErrorMeta } from "@/utils/request/retry-policy"

type DeepLXProviderConfig = Extract<ProviderConfig, { provider: "deeplx" }>
const API_KEY_PLACEHOLDER_RE = /\{\{apiKey\}\}/g

export async function deeplxTranslate(
  sourceText: string,
  fromLang: LangCodeISO6391 | "auto",
  toLang: LangCodeISO6391,
  providerConfig: DeepLXProviderConfig,
  options?: { textFormat?: TranslationTextFormat; signal?: AbortSignal },
): Promise<string> {
  const baseURL = providerConfig.baseURL || DEFAULT_PROVIDER_CONFIG.deeplx.baseURL
  const apiKey = providerConfig.apiKey

  if (!baseURL) {
    throw new Error("DeepLX baseURL is not configured")
  }

  const formatLang = (lang: LangCodeISO6391 | "auto") => {
    if (lang === "auto") return "auto"
    let formattedLang = lang.toUpperCase()
    if (formattedLang === "ZH-TW") formattedLang = "ZH-HANT"
    return formattedLang
  }

  const url = buildDeepLXUrl(baseURL, apiKey)

  const requestBody = JSON.stringify({
    text: sourceText,
    source_lang: formatLang(fromLang),
    target_lang: formatLang(toLang),
    ...(options?.textFormat === "html" ? { tag_handling: "html" } : {}),
  })

  const fetchResponse = await fetchDirect(url, requestBody, options?.signal)

  return parseDeepLXResponse(fetchResponse)
}

async function fetchDirect(url: string, body: string, signal?: AbortSignal) {
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    signal,
  }).catch((error) => {
    throw new Error(`Network error during DeepLX translation: ${error.message}`)
  })

  return resp
}

async function parseDeepLXResponse(resp: {
  ok: boolean
  status: number
  statusText: string
  headers?: Headers
  text: () => Promise<string>
  json: () => Promise<unknown>
}) {
  if (!resp.ok) {
    const errorText = await resp.text().catch(() => "Unable to read error response")
    const error = new Error(
      `DeepLX translation request failed: ${resp.status} ${resp.statusText}${
        errorText ? ` - ${errorText}` : ""
      }`,
    )
    const responseHeaders: Record<string, string> = {}
    resp.headers?.forEach((value, key) => {
      responseHeaders[key.toLowerCase()] = value
    })
    attachRequestErrorMeta(error, {
      statusCode: resp.status,
      responseHeaders,
    })
    throw error
  }

  try {
    const result = (await resp.json()) as { data?: unknown }
    if (typeof result?.data !== "string") {
      throw new TypeError("Unexpected response format from DeepLX translation API")
    }
    return result.data
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`Failed to parse DeepLX translation response: ${message}`, { cause: error })
  }
}

export function buildDeepLXUrl(baseURL: string, apiKey?: string): string {
  if (baseURL.includes("{{apiKey}}")) {
    const normalizedApiKey = apiKey?.trim()
    if (!normalizedApiKey) {
      throw new Error("API key is required when using {{apiKey}} placeholder in DeepLX baseURL")
    }
    return baseURL.replace(API_KEY_PLACEHOLDER_RE, normalizedApiKey)
  }

  return baseURL
}
