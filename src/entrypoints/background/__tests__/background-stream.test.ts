import type { BackgroundTextStreamSnapshot } from "@/types/background-stream"
import { beforeEach, describe, expect, it, vi } from "vitest"

const streamTextMock = vi.fn<(...args: any[]) => any>()
const getModelByIdMock = vi.fn<(...args: any[]) => any>()
const loggerErrorMock = vi.fn<(...args: any[]) => any>()

class MockNoOutputGeneratedError extends Error {
  static isInstance(error: unknown): error is MockNoOutputGeneratedError {
    return error instanceof MockNoOutputGeneratedError
  }
}

vi.mock("ai", () => ({
  streamText: streamTextMock,
  NoOutputGeneratedError: MockNoOutputGeneratedError,
}))

vi.mock("@/utils/providers/model", () => ({
  getModelById: getModelByIdMock,
}))

vi.mock("@/utils/logger", () => ({
  logger: {
    error: loggerErrorMock,
  },
}))

function createMockPort(name: string) {
  let messageListener: ((message: unknown) => void | Promise<void>) | undefined
  let disconnectListener: (() => void) | undefined

  const postMessage = vi.fn<(...args: any[]) => any>()
  const disconnect = vi.fn<(...args: any[]) => any>()

  const port = {
    name,
    postMessage,
    disconnect,
    onMessage: {
      addListener: vi.fn<(...args: any[]) => any>(
        (listener: (message: unknown) => void | Promise<void>) => {
          messageListener = listener
        },
      ),
      removeListener: vi.fn<(...args: any[]) => any>(
        (listener: (message: unknown) => void | Promise<void>) => {
          if (messageListener === listener) {
            messageListener = undefined
          }
        },
      ),
    },
    onDisconnect: {
      addListener: vi.fn<(...args: any[]) => any>((listener: () => void) => {
        disconnectListener = listener
      }),
      removeListener: vi.fn<(...args: any[]) => any>((listener: () => void) => {
        if (disconnectListener === listener) {
          disconnectListener = undefined
        }
      }),
    },
  }

  return {
    port,
    postMessage,
    disconnect,
    async emitMessage(message: unknown) {
      if (!messageListener) {
        throw new Error("Port message listener is not registered")
      }
      await messageListener(message)
    },
    emitDisconnect() {
      disconnectListener?.()
    },
  }
}

describe("background-stream", () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
  })

  it("treats text streams without finish as protocol errors", async () => {
    getModelByIdMock.mockResolvedValue("mock-model")
    streamTextMock.mockReturnValue({
      stream: (async function* () {
        yield { type: "text-delta", text: "Hello" }
      })(),
    })

    const { runStreamTextInBackground } = await import("../background-stream")

    await expect(
      runStreamTextInBackground({
        providerId: "openai-default",
        prompt: "Say hello",
      }),
    ).rejects.toThrow("Invalid AI stream response.")
  })

  it("treats length-finished text streams as truncated output", async () => {
    getModelByIdMock.mockResolvedValue("mock-model")
    streamTextMock.mockReturnValue({
      stream: (async function* () {
        yield { type: "text-delta", text: "partial" }
        yield { type: "finish", finishReason: "length" }
      })(),
    })

    const { runStreamTextInBackground } = await import("../background-stream")

    await expect(
      runStreamTextInBackground({
        providerId: "openai-default",
        prompt: "Say hello",
      }),
    ).rejects.toThrow(
      "The AI output reached the length limit. Please reduce the requested output length and try again.",
    )
  })

  it("streams text via background stream port handler", async () => {
    getModelByIdMock.mockResolvedValue("mock-model")
    streamTextMock.mockReturnValue({
      stream: (async function* () {
        yield { type: "text-delta", text: "Hello" }
        yield { type: "text-delta", text: " world" }
        yield { type: "finish", finishReason: "stop" }
      })(),
      output: Promise.resolve("Hello world"),
    })

    const { handleStreamTextPort } = await import("../background-stream")
    const mockPort = createMockPort("stream-text")

    handleStreamTextPort(mockPort.port as never)
    await mockPort.emitMessage({
      type: "start",
      requestId: "req-text-1",
      payload: {
        providerId: "openai-default",
        instructions: "Be concise",
        prompt: "Say hello",
        reasoning: "low",
      },
    })

    expect(getModelByIdMock).toHaveBeenCalledWith("openai-default")
    expect(streamTextMock).toHaveBeenCalledWith(
      expect.objectContaining({
        instructions: "Be concise",
        reasoning: "low",
      }),
    )
    expect(mockPort.postMessage).toHaveBeenNthCalledWith(1, {
      type: "chunk",
      requestId: "req-text-1",
      data: {
        output: "Hello",
        thinking: {
          status: "complete",
          text: "",
        },
      },
    })
    expect(mockPort.postMessage).toHaveBeenNthCalledWith(2, {
      type: "chunk",
      requestId: "req-text-1",
      data: {
        output: "Hello world",
        thinking: {
          status: "complete",
          text: "",
        },
      },
    })
    expect(mockPort.postMessage).toHaveBeenNthCalledWith(3, {
      type: "done",
      requestId: "req-text-1",
      data: {
        output: "Hello world",
        thinking: {
          status: "complete",
          text: "",
        },
      },
    })
    expect(mockPort.disconnect).toHaveBeenCalledTimes(1)
  })

  it("rejects the removed hosted text provider", async () => {
    const { runStreamTextInBackground } = await import("../background-stream")

    await expect(
      runStreamTextInBackground({
        providerId: "read-frog-free-ai",
        instructions: "Translate text",
        prompt: "Hello world",
      }),
    ).rejects.toThrow("Configure your own AI provider")
  })

  it("ends the thinking phase at the first output delta when no reasoning is emitted", async () => {
    getModelByIdMock.mockResolvedValue("mock-model")
    streamTextMock.mockReturnValue({
      stream: (async function* () {
        yield { type: "start" }
        yield { type: "text-delta", id: "text-1", text: "Hola" }
        yield { type: "text-delta", id: "text-1", text: " mundo" }
        yield { type: "finish", finishReason: "stop" }
      })(),
    })

    const chunkSnapshots: BackgroundTextStreamSnapshot[] = []
    const { runStreamTextInBackground } = await import("../background-stream")
    await runStreamTextInBackground(
      {
        providerId: "openai-default",
        instructions: "Translate text",
        prompt: "Hello world",
      },
      {
        onChunk: (snapshot) => {
          chunkSnapshots.push(snapshot)
        },
      },
    )

    expect(chunkSnapshots[0]).toEqual({
      output: "Hola",
      thinking: { status: "complete", text: "" },
    })
  })

  it("reopens the thinking phase when reasoning arrives after output", async () => {
    getModelByIdMock.mockResolvedValue("mock-model")
    streamTextMock.mockReturnValue({
      stream: (async function* () {
        yield { type: "start" }
        yield { type: "text-delta", id: "text-1", text: "Hola" }
        yield { type: "reasoning-delta", id: "reasoning-1", text: "second guess" }
        yield { type: "text-delta", id: "text-1", text: " mundo" }
        yield { type: "finish", finishReason: "stop" }
      })(),
    })

    const chunkSnapshots: BackgroundTextStreamSnapshot[] = []
    const { runStreamTextInBackground } = await import("../background-stream")
    await runStreamTextInBackground(
      { providerId: "openai-default", instructions: "Translate text", prompt: "Hello world" },
      {
        onChunk: (snapshot) => {
          chunkSnapshots.push(snapshot)
        },
      },
    )

    expect(chunkSnapshots.map((snapshot) => snapshot.thinking)).toEqual([
      { status: "complete", text: "" },
      { status: "thinking", text: "second guess" },
      { status: "complete", text: "second guess" },
    ])
  })

  it("prefers stream onError root cause and posts error once", async () => {
    getModelByIdMock.mockResolvedValue("mock-model")
    const rootCause = Object.assign(new Error("Incorrect API key provided"), {
      responseBody: '{"error":{"message":"Incorrect API key provided"}}',
    })

    streamTextMock.mockImplementation(
      (options: { onError?: (event: { error: unknown }) => void }) => {
        options.onError?.({ error: rootCause })
        return {
          stream: (async function* () {})(),
          get output() {
            throw new Error("text stream should not consume output separately")
          },
        }
      },
    )

    const { handleStreamTextPort } = await import("../background-stream")
    const mockPort = createMockPort("stream-text")

    handleStreamTextPort(mockPort.port as never)
    await mockPort.emitMessage({
      type: "start",
      requestId: "req-text-error",
      payload: {
        providerId: "openai-default",
        prompt: "Say hello",
      },
    })

    const errorMessages = mockPort.postMessage.mock.calls
      .map((call) => call[0] as { type: string; error?: unknown })
      .filter((message) => message.type === "error")

    expect(errorMessages).toHaveLength(1)
    expect(errorMessages[0]).toMatchObject({
      type: "error",
      requestId: "req-text-error",
      error: {
        message: "Incorrect API key provided",
      },
    })
    expect(mockPort.postMessage).not.toHaveBeenCalledWith(expect.objectContaining({ type: "done" }))
  })

  it("keeps outer catch as fallback for pre-stream errors", async () => {
    getModelByIdMock.mockRejectedValue(new Error("Model is undefined"))
    const { handleStreamTextPort } = await import("../background-stream")
    const mockPort = createMockPort("stream-text")

    handleStreamTextPort(mockPort.port as never)
    await mockPort.emitMessage({
      type: "start",
      requestId: "req-text-pre-stream-error",
      payload: {
        providerId: "openai-default",
        prompt: "Say hello",
      },
    })

    expect(mockPort.postMessage).toHaveBeenCalledWith({
      type: "error",
      requestId: "req-text-pre-stream-error",
      error: {
        message: "Model is undefined",
      },
    })
    expect(mockPort.disconnect).toHaveBeenCalledTimes(1)
  })

  it("treats stream port disconnect aborts as expected cancellation", async () => {
    getModelByIdMock.mockResolvedValue("mock-model")
    let streamSignal: AbortSignal | undefined

    streamTextMock.mockImplementation((options: { abortSignal?: AbortSignal }) => {
      streamSignal = options.abortSignal
      return {
        stream: {
          [Symbol.asyncIterator]() {
            return {
              async next() {
                await new Promise<void>((_resolve, reject) => {
                  options.abortSignal?.addEventListener("abort", () => {
                    reject(options.abortSignal?.reason ?? new DOMException("aborted", "AbortError"))
                  })
                })
                return { done: true, value: undefined }
              },
            }
          },
        },
        output: new Promise<string>(() => {}),
      }
    })

    const { handleStreamTextPort } = await import("../background-stream")
    const mockPort = createMockPort("stream-text")

    handleStreamTextPort(mockPort.port as never)
    const startPromise = mockPort.emitMessage({
      type: "start",
      requestId: "req-text-abort",
      payload: {
        providerId: "openai-default",
        prompt: "Say hello",
      },
    })

    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(streamTextMock).toHaveBeenCalledTimes(1)

    mockPort.emitDisconnect()
    await startPromise

    expect(streamSignal?.aborted).toBe(true)
    expect(loggerErrorMock).not.toHaveBeenCalled()
    expect(mockPort.postMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({
        type: "error",
      }),
    )
  })

  it("returns error for invalid text start payload and disconnects", async () => {
    const { handleStreamTextPort } = await import("../background-stream")
    const mockPort = createMockPort("stream-text")

    handleStreamTextPort(mockPort.port as never)
    await mockPort.emitMessage({
      type: "start",
      requestId: "req-text-invalid",
      payload: {
        providerId: "   ",
      },
    })

    expect(mockPort.postMessage).toHaveBeenCalledWith({
      type: "error",
      requestId: "req-text-invalid",
      error: { message: "Invalid stream start payload" },
    })
    expect(mockPort.disconnect).toHaveBeenCalledTimes(1)
    expect(getModelByIdMock).not.toHaveBeenCalled()
  })

  it("disconnects invalid start message without requestId and cannot post error", async () => {
    const { handleStreamTextPort } = await import("../background-stream")
    const mockPort = createMockPort("stream-text")

    handleStreamTextPort(mockPort.port as never)
    await mockPort.emitMessage({
      type: "start",
      payload: {
        providerId: "openai-default",
      },
    })

    expect(mockPort.postMessage).not.toHaveBeenCalled()
    expect(mockPort.disconnect).toHaveBeenCalledTimes(1)
  })

  it("ignores ping messages before stream starts", async () => {
    const { handleStreamTextPort } = await import("../background-stream")
    const mockPort = createMockPort("stream-text")

    handleStreamTextPort(mockPort.port as never)
    await mockPort.emitMessage({
      type: "ping",
      requestId: "req-ping",
    })

    expect(mockPort.postMessage).not.toHaveBeenCalled()
    expect(mockPort.disconnect).not.toHaveBeenCalled()
  })
})
