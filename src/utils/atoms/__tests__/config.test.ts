import { describe, expect, it } from "vitest"
import { DEFAULT_CONFIG } from "@/utils/constants/config"
import { mergeWithArrayOverwrite } from "../config"

describe("mergeWithArrayOverwrite", () => {
  it("should overwrite arrays and merge objects in complex config scenarios", () => {
    const config = {
      language: DEFAULT_CONFIG.language,
      translate: {
        ...DEFAULT_CONFIG.translate,
        page: {
          ...DEFAULT_CONFIG.translate.page,
          autoTranslatePatterns: ["old.com"],
          autoTranslateLanguages: ["eng"],
        },
      },
      selectionToolbar: {
        ...DEFAULT_CONFIG.selectionToolbar,
        disabledSelectionToolbarPatterns: ["gmail.com"],
      },
    }

    const patch = {
      language: { targetCode: "jpn" },
      translate: {
        page: {
          autoTranslatePatterns: ["new.com", "test.org"],
          autoTranslateLanguages: [],
        },
        mode: "replace",
      },
      selectionToolbar: {
        disabledSelectionToolbarPatterns: ["youtube.com"],
      },
    }

    const result = mergeWithArrayOverwrite(config, patch)

    expect(result.translate.page.autoTranslatePatterns).toEqual(["new.com", "test.org"])
    expect(result.translate.page.autoTranslateLanguages).toEqual([])
    expect(result.selectionToolbar.disabledSelectionToolbarPatterns).toEqual(["youtube.com"])

    expect(result.translate.mode).toBe("replace")
    expect(result.selectionToolbar.enabled).toBe(true)

    expect(result).not.toBe(config)
    expect(result.translate.page.autoTranslatePatterns).not.toBe(
      config.translate.page.autoTranslatePatterns,
    )
  })

  it("should handle edge cases and type conversions", () => {
    expect(mergeWithArrayOverwrite({ arr: [1, 2] }, { arr: "string" })).toEqual({ arr: "string" })

    expect(mergeWithArrayOverwrite({ val: "text" }, { val: ["a", "b"] })).toEqual({
      val: ["a", "b"],
    })

    expect(mergeWithArrayOverwrite({ items: ["x"] }, { items: [] })).toEqual({ items: [] })

    expect(mergeWithArrayOverwrite({ a: null }, { a: 1, b: undefined })).toEqual({
      a: 1,
      b: undefined,
    })
  })
})
