import { describe, expect, it } from "vitest"
import { attachRequestErrorMeta } from "@/utils/request/retry-policy"
import { classifyTranslationError } from "../translation-error"

describe("classifyTranslationError", () => {
  it.each([
    [401, "authentication"],
    [403, "authentication"],
    [402, "quota"],
    [429, "rateLimit"],
    [404, "configuration"],
    [500, "provider"],
  ] as const)("maps HTTP %s to %s", (statusCode, kind) => {
    const error = attachRequestErrorMeta(new Error("request failed"), { statusCode })
    expect(classifyTranslationError(error)).toMatchObject({ kind, statusCode })
  })

  it("recognizes network failures without an HTTP response", () => {
    expect(classifyTranslationError(new TypeError("Failed to fetch"))).toMatchObject({
      kind: "network",
    })
  })

  it("does not persist raw provider messages", () => {
    const error = attachRequestErrorMeta(new Error("secret-token-value"), { statusCode: 500 })
    const normalized = classifyTranslationError(error)

    expect(normalized.message).not.toContain("secret-token-value")
    expect(normalized.message).toBe("The translation service returned an error.")
  })
})
