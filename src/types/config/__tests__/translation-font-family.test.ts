import { describe, expect, it } from "vitest"
import { translationNodeStyleConfigSchema } from "../translate"

describe("translation font family config", () => {
  it("accepts the clerical-script preset", () => {
    expect(
      translationNodeStyleConfigSchema.parse({
        preset: "textColor",
        isCustom: false,
        customCSS: null,
        color: "#176e69",
        fontFamily: "lisu",
      }).fontFamily,
    ).toBe("lisu")
  })

  it("coerces the removed custom font setting to page inheritance", () => {
    expect(
      translationNodeStyleConfigSchema.parse({
        preset: "textColor",
        isCustom: false,
        customCSS: null,
        color: "#176e69",
        fontFamily: "custom",
        customFontFamily: '"LXGW WenKai", serif',
      }),
    ).toEqual({
      preset: "textColor",
      isCustom: false,
      customCSS: null,
      color: "#176e69",
      fontFamily: "inherit",
    })
  })
})
