// @vitest-environment jsdom
import type { ReactElement } from "react"
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react"
import { createStore, Provider } from "jotai"
import { afterEach, describe, expect, it, vi } from "vitest"
import { TooltipProvider } from "@/components/ui/base-ui/tooltip"
import { configAtom } from "@/utils/atoms/config"
import { DEFAULT_CONFIG } from "@/utils/constants/config"
import { ShadowWrapperContext } from "@/utils/react-shadow-host/create-shadow-host"
import { ErrorButton } from "../error-button"
import { RetryButton } from "../retry-button"

vi.mock("@/utils/host/translate/retry-failed-translations", () => ({
  retryFailedTranslationUnit: vi.fn<(...args: any[]) => any>().mockResolvedValue(true),
}))

describe("translation error shadow portals", () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    document.body.innerHTML = ""
  })

  function renderInShadow(ui: ReactElement) {
    const store = createStore()
    store.set(configAtom, DEFAULT_CONFIG)

    const shadowWrapper = document.createElement("div")
    shadowWrapper.id = "shadow-wrapper"
    document.body.appendChild(shadowWrapper)

    const result = render(
      <Provider store={store}>
        <ShadowWrapperContext value={shadowWrapper}>
          <TooltipProvider>{ui}</TooltipProvider>
        </ShadowWrapperContext>
      </Provider>,
    )

    return { shadowWrapper, ...result }
  }

  it("mounts retry tooltip content inside the shadow wrapper", async () => {
    const { container, shadowWrapper } = renderInShadow(
      <RetryButton failureId="translation-failure-1" />,
    )
    const trigger = container.querySelector("[data-slot='tooltip-trigger']")

    expect(trigger).toBeTruthy()
    fireEvent.mouseEnter(trigger!)
    fireEvent.focus(trigger!)

    await waitFor(() => {
      expect(shadowWrapper.querySelector("[data-slot='tooltip-content']")).toBeTruthy()
    })

    const tooltip = shadowWrapper.querySelector("[data-slot='tooltip-content']")

    expect(tooltip).toHaveTextContent("translationError.retry")
    expect(shadowWrapper.contains(tooltip)).toBe(true)
  })

  it("mounts error hover card content inside the shadow wrapper", async () => {
    const error = {
      kind: "provider" as const,
      message: "The translation service returned an error.",
      statusCode: 500,
    }

    const { container, shadowWrapper } = renderInShadow(<ErrorButton error={error} />)
    const trigger = container.querySelector("[data-slot='hover-card-trigger']")

    expect(trigger).toBeTruthy()
    fireEvent.mouseEnter(trigger!)

    await waitFor(() => {
      expect(shadowWrapper.querySelector("[data-slot='hover-card-content']")).toBeTruthy()
    })

    const hoverCard = shadowWrapper.querySelector("[data-slot='hover-card-content']")

    expect(hoverCard).toHaveTextContent("translationError.title")
    expect(hoverCard).toHaveTextContent("translationError.kind.provider")
    expect(shadowWrapper.contains(hoverCard)).toBe(true)
  })
})
