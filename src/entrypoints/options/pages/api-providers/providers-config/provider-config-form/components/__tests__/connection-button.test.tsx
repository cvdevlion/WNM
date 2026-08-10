// @vitest-environment jsdom

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_PROVIDER_CONFIG } from "@/utils/constants/providers"
import { ConnectionTestButton } from "../connection-button"

const mutationMock = vi.hoisted(() => ({
  isPending: false,
  mutate: vi.fn<(...args: any[]) => any>(),
  reset: vi.fn<() => void>(),
}))

vi.mock("@tanstack/react-query", () => ({
  useMutation: () => mutationMock,
}))

vi.mock("@/utils/config/api", () => ({
  getObjectWithoutAPIKeys: () => ({}),
}))

vi.mock("@/utils/host/translate/execute-translate", () => ({
  executeTranslate: vi.fn<(...args: any[]) => any>(),
}))

describe("ConnectionTestButton", () => {
  beforeEach(() => {
    mutationMock.mutate.mockReset()
    mutationMock.reset.mockReset()
  })

  it("disables connection testing until required custom provider fields are ready", () => {
    const providerConfig = {
      ...DEFAULT_PROVIDER_CONFIG["openai-compatible"],
      apiKey: "test-key",
    }

    render(<ConnectionTestButton providerConfig={providerConfig} />)

    expect(
      screen.getByRole("button", {
        name: "options.apiProviders.testConnection.button",
      }),
    ).toBeDisabled()
  })

  it("clears successful feedback when the Open Responses endpoint changes", async () => {
    const providerConfig = {
      ...DEFAULT_PROVIDER_CONFIG["open-responses"],
      apiKey: "test-key",
      url: "https://llm.example.org/v1/responses",
      model: {
        ...DEFAULT_PROVIDER_CONFIG["open-responses"].model,
        customModel: "translation-model",
      },
    }
    const { rerender } = render(<ConnectionTestButton providerConfig={providerConfig} />)

    fireEvent.click(
      screen.getByRole("button", {
        name: "options.apiProviders.testConnection.button",
      }),
    )
    const [variables, callbacks] = mutationMock.mutate.mock.calls.at(-1)!
    act(() => {
      void callbacks.onSuccess(undefined, variables)
    })

    expect(
      screen.getByRole("button", {
        name: "options.apiProviders.testConnection.retest",
      }),
    ).toBeInTheDocument()
    expect(screen.getByText("options.apiProviders.testConnection.successTitle")).toBeInTheDocument()

    rerender(
      <ConnectionTestButton
        providerConfig={{
          ...providerConfig,
          url: "https://api.example.com/v2/responses",
        }}
      />,
    )

    expect(
      screen.getByRole("button", {
        name: "options.apiProviders.testConnection.button",
      }),
    ).toBeInTheDocument()
    expect(
      screen.queryByText("options.apiProviders.testConnection.successTitle"),
    ).not.toBeInTheDocument()
  })

  it("turns authentication failures into actionable feedback", () => {
    const providerConfig = {
      ...DEFAULT_PROVIDER_CONFIG.openai,
      apiKey: "expired-key",
    }

    render(<ConnectionTestButton providerConfig={providerConfig} />)

    fireEvent.click(
      screen.getByRole("button", {
        name: "options.apiProviders.testConnection.button",
      }),
    )
    const [variables, callbacks] = mutationMock.mutate.mock.calls.at(-1)!
    act(() => {
      void callbacks.onError(new Error("401 Unauthorized: invalid API key"), variables)
    })

    expect(
      screen.getByText("options.apiProviders.testConnection.failures.authenticationTitle"),
    ).toBeInTheDocument()
    expect(screen.getByText("401 Unauthorized: invalid API key")).toBeInTheDocument()
  })

  it("ignores a result from the previous Open Responses endpoint", async () => {
    const providerConfig = {
      ...DEFAULT_PROVIDER_CONFIG["open-responses"],
      apiKey: "test-key",
      url: "https://llm.example.org/v1/responses",
      model: {
        ...DEFAULT_PROVIDER_CONFIG["open-responses"].model,
        customModel: "translation-model",
      },
    }
    const { rerender } = render(<ConnectionTestButton providerConfig={providerConfig} />)

    await waitFor(() => expect(mutationMock.reset).toHaveBeenCalled())
    const initialResetCount = mutationMock.reset.mock.calls.length
    fireEvent.click(
      screen.getByRole("button", {
        name: "options.apiProviders.testConnection.button",
      }),
    )
    const [variables, callbacks] = mutationMock.mutate.mock.calls.at(-1)!

    rerender(
      <ConnectionTestButton
        providerConfig={{
          ...providerConfig,
          url: "https://api.example.com/v2/responses",
        }}
      />,
    )
    await waitFor(() => expect(mutationMock.reset).toHaveBeenCalledTimes(initialResetCount + 1))

    act(() => {
      void callbacks.onSuccess(undefined, variables)
    })

    expect(
      screen.getByRole("button", {
        name: "options.apiProviders.testConnection.button",
      }),
    ).toBeInTheDocument()
  })
})
