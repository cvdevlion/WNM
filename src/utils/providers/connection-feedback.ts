export type ProviderConnectionFailureKind =
  | "authentication"
  | "endpoint"
  | "model"
  | "rate-limit"
  | "timeout"
  | "unknown"

function errorText(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).toLowerCase()
}

/** Convert provider-specific errors into a small set of actionable UI states. */
export function classifyProviderConnectionFailure(error: unknown): ProviderConnectionFailureKind {
  const message = errorText(error)

  if (
    /\b(401|403)\b/.test(message) ||
    message.includes("unauthorized") ||
    message.includes("forbidden") ||
    message.includes("authentication") ||
    message.includes("api key") ||
    message.includes("api_key") ||
    message.includes("invalid key")
  ) {
    return "authentication"
  }

  if (
    message.includes("model_not_found") ||
    message.includes("model not found") ||
    message.includes("unknown model") ||
    message.includes("invalid model") ||
    (message.includes("does not exist") && message.includes("model"))
  ) {
    return "model"
  }

  if (
    /\b429\b/.test(message) ||
    message.includes("rate limit") ||
    message.includes("rate_limit") ||
    message.includes("quota") ||
    message.includes("too many requests")
  ) {
    return "rate-limit"
  }

  if (
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("deadline exceeded") ||
    message.includes("aborterror")
  ) {
    return "timeout"
  }

  if (
    /\b(404|502|503|504)\b/.test(message) ||
    message.includes("fetch failed") ||
    message.includes("failed to fetch") ||
    message.includes("connection refused") ||
    message.includes("econnrefused") ||
    message.includes("enotfound") ||
    message.includes("network error")
  ) {
    return "endpoint"
  }

  return "unknown"
}
