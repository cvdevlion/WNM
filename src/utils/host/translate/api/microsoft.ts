import type { TranslationTextFormat } from "@/types/config/translate"
import { attachRequestErrorMeta } from "@/utils/request/retry-policy"

const TOKEN_REFRESH_MARGIN_MS = 60_000
const DEFAULT_TOKEN_TTL_MS = 8 * 60_000

let cachedToken: { value: string; expiresAt: number } | null = null
let inFlightTokenRefresh: Promise<string> | null = null

function parseJwtExpiryMs(token: string): number {
  try {
    const parts = token.split(".")
    if (parts.length < 2) return Date.now() + DEFAULT_TOKEN_TTL_MS
    const base64 = parts[1]!.replace(/-/g, "+").replace(/_/g, "/")
    const payload = JSON.parse(atob(base64)) as { exp?: unknown }
    if (typeof payload.exp === "number" && Number.isFinite(payload.exp)) {
      return payload.exp * 1000
    }
  } catch {
    // Non-JWT or test token string: fall back to conservative TTL.
  }
  return Date.now() + DEFAULT_TOKEN_TTL_MS
}

export function resetMicrosoftTokenCache(): void {
  cachedToken = null
  inFlightTokenRefresh = null
}

async function getMicrosoftToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedToken && Date.now() + TOKEN_REFRESH_MARGIN_MS < cachedToken.expiresAt) {
    return cachedToken.value
  }

  if (!forceRefresh && inFlightTokenRefresh) {
    return await inFlightTokenRefresh
  }

  const refreshPromise = refreshMicrosoftToken()
    .then((token) => {
      cachedToken = {
        value: token,
        expiresAt: parseJwtExpiryMs(token),
      }
      return token
    })
    .finally(() => {
      if (inFlightTokenRefresh === refreshPromise) {
        inFlightTokenRefresh = null
      }
    })

  inFlightTokenRefresh = refreshPromise
  return await refreshPromise
}

function buildResponseHeadersRecord(headers?: Headers): Record<string, string> | undefined {
  if (!headers) return undefined
  const record: Record<string, string> = {}
  headers.forEach((value, key) => {
    record[key.toLowerCase()] = value
  })
  return record
}

export async function microsoftTranslate(
  source: string,
  fromLang: string,
  toLang: string,
  options?: { textFormat?: TranslationTextFormat; signal?: AbortSignal },
): Promise<string>
export async function microsoftTranslate(
  source: string[],
  fromLang: string,
  toLang: string,
  options?: { textFormat?: TranslationTextFormat; signal?: AbortSignal },
): Promise<string[]>
export async function microsoftTranslate(
  source: string | string[],
  fromLang: string,
  toLang: string,
  options?: { textFormat?: TranslationTextFormat; signal?: AbortSignal },
): Promise<string | string[]> {
  const isSingle = typeof source === "string"
  const texts = isSingle ? [source] : source

  if (texts.length === 0) {
    return []
  }

  const effectiveFromLang = fromLang === "auto" ? "" : fromLang
  const textType = options?.textFormat === "html" ? "html" : "plain"
  const url = `https://api-edge.cognitive.microsofttranslator.com/translate?from=${effectiveFromLang}&to=${toLang}&api-version=3.0&includeSentenceLength=true&textType=${textType}`
  const body = JSON.stringify(texts.map((text) => ({ Text: text })))

  const sendRequest = async (token: string) =>
    fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Ocp-Apim-Subscription-Key": token,
        Authorization: `Bearer ${token}`,
      },
      body,
      signal: options?.signal,
    }).catch((error) => {
      throw new Error(`Network error during Microsoft translation: ${error.message}`)
    })

  let token = await getMicrosoftToken()
  let resp = await sendRequest(token)

  // If a cached token was rejected with 401, force-refresh once and retry.
  if (resp.status === 401 && cachedToken) {
    token = await getMicrosoftToken(true)
    resp = await sendRequest(token)
  }

  if (!resp.ok) {
    const errorText = await resp.text().catch(() => "Unable to read error response")
    const error = new Error(
      `Microsoft translation request failed: ${resp.status} ${resp.statusText}${
        errorText ? ` - ${errorText}` : ""
      }`,
    )
    attachRequestErrorMeta(error, {
      statusCode: resp.status,
      responseHeaders: buildResponseHeadersRecord(resp.headers),
    })
    throw error
  }

  try {
    const result = await resp.json()

    if (!Array.isArray(result) || result.length !== texts.length) {
      throw new Error(
        `Unexpected response format: expected ${texts.length} results, got ${Array.isArray(result) ? result.length : "non-array"}`,
      )
    }

    const translations = result.map(
      (item: { translations?: { text?: string }[] }, index: number) => {
        const text = item?.translations?.[0]?.text
        if (text === null || text === undefined) {
          throw new Error(`Missing translation for item at index ${index}`)
        }
        return text
      },
    )

    return isSingle ? translations[0]! : translations
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`Failed to parse Microsoft translation response: ${message}`, { cause: error })
  }
}

export async function refreshMicrosoftToken(signal?: AbortSignal): Promise<string> {
  try {
    const resp = await fetch("https://edge.microsoft.com/translate/auth", { signal })

    if (!resp.ok) {
      const error = new Error(
        `Failed to refresh Microsoft token: ${resp.status} ${resp.statusText}`,
      )
      attachRequestErrorMeta(error, {
        statusCode: resp.status,
        responseHeaders: buildResponseHeadersRecord(resp.headers),
      })
      throw error
    }

    return await resp.text()
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Failed to refresh Microsoft token:")) {
      throw error
    }
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`Error refreshing Microsoft token: ${message}`, { cause: error })
  }
}
