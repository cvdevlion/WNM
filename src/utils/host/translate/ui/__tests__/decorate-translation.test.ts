// @vitest-environment jsdom

import { describe, expect, it } from "vitest"
import { updateTranslationNodeFont } from "../decorate-translation"

function createStyle(fontFamily: "inherit" | "sans" | "serif" | "kai" | "fangsong" | "lisu") {
  return {
    preset: "textColor" as const,
    isCustom: false,
    customCSS: null,
    color: "#176e69",
    fontFamily,
  }
}

describe("translation font decoration", () => {
  it("applies a cross-platform Song serif stack to existing translations", () => {
    const translated = document.createElement("span")
    translated.dataset.readFrogCustomTranslationStyle = "textColor"
    document.body.appendChild(translated)

    updateTranslationNodeFont(document, createStyle("serif"))

    expect(translated.style.getPropertyValue("--read-frog-translation-font-family")).toContain(
      "Songti SC",
    )
    expect(translated.style.getPropertyValue("--read-frog-translation-font-family")).toContain(
      "Noto Serif CJK SC",
    )
  })

  it("updates existing translations inside open shadow roots", () => {
    const host = document.createElement("div")
    const shadowRoot = host.attachShadow({ mode: "open" })
    const translated = document.createElement("span")
    translated.dataset.readFrogCustomTranslationStyle = "textColor"
    shadowRoot.appendChild(translated)
    document.body.appendChild(host)

    updateTranslationNodeFont(document, createStyle("kai"))

    expect(translated.style.getPropertyValue("--read-frog-translation-font-family")).toContain(
      "KaiTi",
    )
  })

  it("applies a cross-platform clerical-script stack", () => {
    const translated = document.createElement("span")
    translated.dataset.readFrogCustomTranslationStyle = "textColor"
    document.body.appendChild(translated)

    updateTranslationNodeFont(document, createStyle("lisu"))

    expect(translated.style.getPropertyValue("--read-frog-translation-font-family")).toContain(
      "LiSu",
    )
    expect(translated.style.getPropertyValue("--read-frog-translation-font-family")).toContain(
      "STLiti",
    )
  })
})
