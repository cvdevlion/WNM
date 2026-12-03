import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getRequestErrorMeta } from "@/utils/request/retry-policy"
import { microsoftTranslate, resetMicrosoftTokenCache } from "../microsoft"

function makeJwt(expSeconds: number): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }))
  const payload = btoa(JSON.stringify({ exp: expSeconds }))
  return `${header}.${payload}.sig`
}

function resolveRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input
  if (input instanceof URL) return input.href
  return input.url
}

describe("microsoftTranslate", () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    resetMicrosoftTokenCache()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    vi.restoreAllMocks()
  })

  it("caches JWT token across consecutive requests and deduplicates concurrent refreshes", async () => {
    const validToken = makeJwt(Math.floor(Date.now() / 1000) + 600)
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = resolveRequestUrl(input)
      if (url.includes("/translate/auth")) {
        return new Response(validToken, { status: 200 })
      }
      return new Response(JSON.stringify([{ translations: [{ text: "Hello translated" }] }]), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    })
    globalThis.fetch = fetchMock

    const [first, second] = await Promise.all([
      microsoftTranslate("hello", "en", "zh-Hans"),
      microsoftTranslate("world", "en", "zh-Hans"),
    ])
    const third = await microsoftTranslate("again", "en", "zh-Hans")

    expect(first).toBe("Hello translated")
    expect(second).toBe("Hello translated")
    expect(third).toBe("Hello translated")

    const authCalls = fetchMock.mock.calls.filter(([input]) =>
      resolveRequestUrl(input).includes("/translate/auth"),
    )
    expect(authCalls).toHaveLength(1)
  })

  it("force-refreshes token once on 401 and attaches statusCode/headers metadata on failure", async () => {
    const firstToken = makeJwt(Math.floor(Date.now() / 1000) + 600)
    const refreshedToken = makeJwt(Math.floor(Date.now() / 1000) + 900)
    let authCount = 0
    let translateCount = 0

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = resolveRequestUrl(input)
      if (url.includes("/translate/auth")) {
        authCount += 1
        return new Response(authCount === 1 ? firstToken : refreshedToken, { status: 200 })
      }
      translateCount += 1
      if (translateCount === 1) {
        return new Response("Unauthorized", { status: 401, statusText: "Unauthorized" })
      }
      return new Response("Rate limited", {
        status: 429,
        statusText: "Too Many Requests",
        headers: { "retry-after": "5" },
      })
    })
    globalThis.fetch = fetchMock

    let thrown: unknown
    try {
      await microsoftTranslate("hello", "en", "zh-Hans")
    } catch (error) {
      thrown = error
    }

    expect(authCount).toBe(2)
    expect(translateCount).toBe(2)
    expect(thrown).toBeInstanceOf(Error)
    const meta = getRequestErrorMeta(thrown)
    expect(meta?.statusCode).toBe(429)
    expect((meta?.responseHeaders as Record<string, string> | undefined)?.["retry-after"]).toBe("5")
  })
})
