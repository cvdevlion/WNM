import type { TranslationErrorInfo } from "@/types/translation-state"
import { getRequestErrorMeta } from "@/utils/request/retry-policy"

const AUTH_RE = /api[ _-]?key|unauthori[sz]ed|authentication|invalid key|access denied/i
const QUOTA_RE = /quota|billing|payment required|insufficient (?:credit|balance|fund)/i
const CONFIG_RE = /model.+(?:not found|does not exist)|invalid model|endpoint|base ?url/i

const ERROR_MESSAGES: Record<TranslationErrorInfo["kind"], string> = {
  configuration: "Translation service configuration needs attention.",
  authentication: "Translation service authentication failed.",
  quota: "Translation service quota or balance is insufficient.",
  rateLimit: "Translation requests are being rate limited.",
  network: "The translation service could not be reached.",
  provider: "The translation service returned an error.",
  unknown: "Translation failed for an unknown reason.",
}

export function classifyTranslationError(error: unknown): TranslationErrorInfo {
  const meta = getRequestErrorMeta(error)
  const rawMessage =
    error instanceof Error ? error.message : typeof error === "string" ? error : ""
  const statusCode = meta.statusCode

  let kind: TranslationErrorInfo["kind"]
  if (statusCode === 401 || statusCode === 403) {
    kind = "authentication"
  } else if (statusCode === 402) {
    kind = "quota"
  } else if (statusCode === 429 || meta.kind === "rate-limit") {
    kind = "rateLimit"
  } else if (AUTH_RE.test(rawMessage)) {
    kind = "authentication"
  } else if (QUOTA_RE.test(rawMessage)) {
    kind = "quota"
  } else if (meta.kind === "network" || meta.kind === "timeout") {
    kind = "network"
  } else if (statusCode === 404 || CONFIG_RE.test(rawMessage)) {
    kind = "configuration"
  } else if (statusCode !== undefined || meta.kind === "bad-request") {
    kind = "provider"
  } else {
    kind = "unknown"
  }

  return {
    kind,
    message: ERROR_MESSAGES[kind],
    ...(statusCode === undefined ? {} : { statusCode }),
  }
}
