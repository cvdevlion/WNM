// @vitest-environment jsdom

import type { ReactNode } from "react"
import type { Config } from "@/types/config/config"
import { fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_CONFIG } from "@/utils/constants/config"
import { HoverTranslationSection } from "../hover-translation"
import { PersonalizedPromptsSection } from "../personalized-prompts"
import { PreferenceSection } from "../preference"
import { TranslationStyleSection } from "../translation-style"

const { translateAtom, setTranslateMock, testState } = vi.hoisted(() => ({
  translateAtom: {},
  setTranslateMock: vi.fn<(value: Partial<Config["translate"]>) => Promise<void>>(),
  testState: {
    translate: null as Config["translate"] | null,
  },
}))

vi.mock("jotai", () => ({
  useAtom: (atom: object) => {
    if (atom !== translateAtom || !testState.translate) {
      throw new Error("Unexpected atom")
    }
    return [testState.translate, setTranslateMock]
  },
  useAtomValue: (atom: object) => {
    if (atom !== translateAtom || !testState.translate) {
      throw new Error("Unexpected atom")
    }
    return testState.translate
  },
}))

vi.mock("@/utils/host/translate/ui/decorate-translation", () => ({
  decorateTranslationNode: vi.fn<() => void>(),
}))

vi.mock("@/components/debounced-color-picker", () => ({
  DebouncedColorPicker: ({ onCommit }: { onCommit: (color: string) => void }) => (
    <button type="button" aria-label="custom-color" onClick={() => onCommit("#b84c35")}>
      color
    </button>
  ),
}))

vi.mock("@/utils/atoms/config", () => ({
  configFieldsAtomMap: {
    translate: translateAtom,
  },
}))

vi.mock("@/components/ui/base-ui/select", () => ({
  Select: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SelectTrigger: ({ children }: { children: ReactNode }) => (
    <button type="button" role="combobox">
      {children}
    </button>
  ),
  SelectValue: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SelectGroup: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SelectItem: ({ children }: { children: ReactNode }) => <div role="option">{children}</div>,
}))

function renderInRouter(ui: ReactNode) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}

describe("translation page sections", () => {
  beforeEach(() => {
    testState.translate = structuredClone(DEFAULT_CONFIG.translate)
    setTranslateMock.mockReset()
    setTranslateMock.mockResolvedValue()
  })

  it("sends the mode row to the shortcut that switches it", () => {
    renderInRouter(<PreferenceSection />)

    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/shortcuts?section=translation-mode-shortcut",
    )
  })

  it("sends the hover row to the hotkey that triggers it", () => {
    renderInRouter(<HoverTranslationSection />)

    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/shortcuts?section=node-translation-hotkey",
    )
  })

  it("shows the preset and its preview while the style is not custom", () => {
    testState.translate!.translationNodeStyle.isCustom = false

    const { container } = renderInRouter(<TranslationStyleSection />)

    expect(
      screen.getByRole("radio", {
        name: "options.translation.translationStyle.style.textColor",
      }),
    ).toHaveAttribute("aria-checked", "true")
    expect(container.querySelector("#style-preview")).toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  it("trades the preset and preview for a way into the CSS editor once the style is custom", () => {
    testState.translate!.translationNodeStyle.isCustom = true

    const { container } = renderInRouter(<TranslationStyleSection />)

    expect(container.querySelector(".translation-style-grid")).not.toBeInTheDocument()
    expect(container.querySelector("#style-preview")).not.toBeInTheDocument()
    expect(screen.getByRole("link")).toHaveAttribute("href", "/page-translation/custom-css")
  })

  it("updates the translation color without changing the selected style", () => {
    const translate = testState.translate!
    renderInRouter(<TranslationStyleSection />)

    fireEvent.click(screen.getByRole("button", { name: "custom-color" }))

    expect(setTranslateMock).toHaveBeenCalledWith({
      translationNodeStyle: { ...translate.translationNodeStyle, color: "#b84c35" },
    })
  })

  it("offers black as a one-click translation color", () => {
    const translate = testState.translate!
    renderInRouter(<TranslationStyleSection />)

    fireEvent.click(
      screen.getByRole("radio", {
        name: "options.translation.translationStyle.colors.black",
      }),
    )

    expect(setTranslateMock).toHaveBeenCalledWith({
      translationNodeStyle: { ...translate.translationNodeStyle, color: "#000000" },
    })
  })

  it("selects Song serif without changing the configured color and style", () => {
    const translate = testState.translate!
    renderInRouter(<TranslationStyleSection />)

    fireEvent.click(
      screen.getByRole("radio", {
        name: "options.translation.translationStyle.fonts.serif.title",
      }),
    )

    expect(setTranslateMock).toHaveBeenCalledWith({
      translationNodeStyle: { ...translate.translationNodeStyle, fontFamily: "serif" },
    })
  })

  it("offers six balanced Chinese typeface choices", () => {
    renderInRouter(<TranslationStyleSection />)

    expect(screen.getAllByRole("radio", { name: /translationStyle\.fonts\./ })).toHaveLength(6)
    expect(
      screen.getByRole("radio", {
        name: "options.translation.translationStyle.fonts.lisu.title",
      }),
    ).toBeInTheDocument()
  })

  it("hides the in-page status control without changing translation settings", () => {
    renderInRouter(<TranslationStyleSection />)

    fireEvent.click(screen.getAllByRole("switch")[0]!)

    expect(setTranslateMock).toHaveBeenCalledWith({ readingControl: { enabled: false } })
  })

  it("sends the prompts row to the page that holds the prompt list", () => {
    renderInRouter(<PersonalizedPromptsSection />)

    expect(screen.getByRole("link")).toHaveAttribute("href", "/page-translation/prompts")
  })

  it("toggles hover translation without disturbing the hotkey it listens for", () => {
    const translate = testState.translate!
    translate.node.enabled = true

    renderInRouter(<HoverTranslationSection />)

    fireEvent.click(screen.getAllByRole("switch")[0]!)

    expect(setTranslateMock).toHaveBeenCalledWith({
      node: { ...translate.node, enabled: false },
    })
  })

  it("toggles fresh hover translations without disturbing the hover trigger", () => {
    const translate = testState.translate!

    renderInRouter(<HoverTranslationSection />)

    const switches = screen.getAllByRole("switch")
    expect(switches).toHaveLength(2)
    fireEvent.click(switches[1]!)

    expect(setTranslateMock).toHaveBeenCalledWith({
      node: { ...translate.node, forceRetranslation: true },
    })
  })
})
