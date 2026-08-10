// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ThemePresetSelect } from "./theme-preset-select"

const { setThemePreset, themeState } = vi.hoisted(() => ({
  setThemePreset: vi.fn<(preset: string) => void>(),
  themeState: { preset: "paper" },
}))

vi.mock("@/components/providers/theme-provider", () => ({
  useTheme: () => ({
    themePreset: themeState.preset,
    setThemePreset,
  }),
}))

vi.mock("@/utils/i18n", () => ({
  i18n: { t: (key: string) => key },
}))

describe("ThemePresetSelect", () => {
  beforeEach(() => {
    themeState.preset = "paper"
    setThemePreset.mockReset()
  })

  it("shows three independent interface styles and marks the current style", () => {
    render(<ThemePresetSelect />)

    const choices = screen.getAllByRole("radio")
    expect(choices).toHaveLength(3)
    const [paperChoice, moonChoice] = choices
    if (!paperChoice || !moonChoice) throw new Error("Expected paper and moon theme choices")
    expect(paperChoice).toHaveAttribute("aria-checked", "true")
    expect(moonChoice).toHaveAttribute("aria-checked", "false")
  })

  it("selects the moon style without changing the light and dark mode", () => {
    render(<ThemePresetSelect />)

    const moonChoice = screen.getAllByRole("radio").at(1)
    if (!moonChoice) throw new Error("Expected the moon theme choice")
    fireEvent.click(moonChoice)

    expect(setThemePreset).toHaveBeenCalledWith("moon")
  })
})
