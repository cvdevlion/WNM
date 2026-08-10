import { describe, expect, it } from "vitest"
import { getDefaultAnalyticsEnabled } from "../analytics"

describe("analytics constants", () => {
  it("disables analytics by default in every browser", () => {
    expect(getDefaultAnalyticsEnabled("chrome")).toBe(false)
    expect(getDefaultAnalyticsEnabled("edge")).toBe(false)
    expect(getDefaultAnalyticsEnabled("firefox")).toBe(false)
  })
})
