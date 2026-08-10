import { describe, expect, it } from "vitest"
import { classifyProviderConnectionFailure } from "../connection-feedback"

describe("classifyProviderConnectionFailure", () => {
  it.each([
    ["401 Unauthorized: invalid API key", "authentication"],
    ["model_not_found: translation-model", "model"],
    ["429 Too Many Requests", "rate-limit"],
    ["Request timed out after 30 seconds", "timeout"],
    ["fetch failed: ECONNREFUSED", "endpoint"],
    ["Unexpected provider response", "unknown"],
  ] as const)("classifies %s as %s", (message, expected) => {
    expect(classifyProviderConnectionFailure(new Error(message))).toBe(expected)
  })
})
