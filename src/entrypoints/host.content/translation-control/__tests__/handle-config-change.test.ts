// @vitest-environment jsdom

import type { PageTranslationManager } from "../page-translation"
import type { Config } from "@/types/config/config"
import { describe, expect, it, vi } from "vitest"
import { handleTranslationModeChange } from "../handle-config-change"

function createMockConfig(
  mode: "bilingual" | "translationOnly",
  color = "#176e69",
  fontFamily: "inherit" | "serif" = "inherit",
): Config {
  return {
    translate: {
      mode,
      translationNodeStyle: { color, fontFamily },
    },
  } as Config
}

function createMockManager(isActive: boolean) {
  const restartForModeChange = vi.fn<(...args: any[]) => any>().mockResolvedValue(undefined)
  const manager = {
    isActive,
    restartForModeChange,
  } as unknown as PageTranslationManager

  return { manager, restartForModeChange }
}

describe("handleTranslationModeChange", () => {
  it("should trigger re-translation when mode changes and manager is active", () => {
    const { manager, restartForModeChange } = createMockManager(true)

    handleTranslationModeChange(
      createMockConfig("translationOnly"),
      createMockConfig("bilingual"),
      manager,
    )

    expect(restartForModeChange).toHaveBeenCalledOnce()
  })

  it("should not trigger when mode stays the same", () => {
    const { manager, restartForModeChange } = createMockManager(true)

    handleTranslationModeChange(
      createMockConfig("bilingual"),
      createMockConfig("bilingual"),
      manager,
    )

    expect(restartForModeChange).not.toHaveBeenCalled()
  })

  it("should not trigger when manager is not active", () => {
    const { manager, restartForModeChange } = createMockManager(false)

    handleTranslationModeChange(
      createMockConfig("translationOnly"),
      createMockConfig("bilingual"),
      manager,
    )

    expect(restartForModeChange).not.toHaveBeenCalled()
  })

  it("updates translations already on the page when the configured color changes", () => {
    const translated = document.createElement("span")
    translated.dataset.readFrogCustomTranslationStyle = "textColor"
    document.body.appendChild(translated)
    const { manager } = createMockManager(true)

    handleTranslationModeChange(
      createMockConfig("bilingual", "#b84c35"),
      createMockConfig("bilingual", "#176e69"),
      manager,
    )

    expect(translated.style.getPropertyValue("--read-frog-translation")).toBe("#b84c35")
  })

  it("updates translations already on the page when the Chinese font changes", () => {
    const translated = document.createElement("span")
    translated.dataset.readFrogCustomTranslationStyle = "textColor"
    document.body.appendChild(translated)
    const { manager } = createMockManager(true)

    handleTranslationModeChange(
      createMockConfig("bilingual", "#176e69", "serif"),
      createMockConfig("bilingual", "#176e69", "inherit"),
      manager,
    )

    expect(translated.style.getPropertyValue("--read-frog-translation-font-family")).toContain(
      "SimSun",
    )
  })
})
