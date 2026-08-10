// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_CONFIG } from "@/utils/constants/config"
import {
  clearFailedTranslationUnits,
  getFailedTranslationUnitCount,
  registerFailedTranslationUnit,
} from "../failed-translation-registry"
import {
  retryAllFailedTranslationUnits,
  retryFailedTranslationUnit,
} from "../retry-failed-translations"

const mocks = vi.hoisted(() => ({
  getLocalConfig: vi.fn<(...args: any[]) => any>(),
  discardFailure: vi.fn<(...args: any[]) => any>(),
  resolveFailure: vi.fn<(...args: any[]) => any>(),
  translateBilingual: vi.fn<(...args: any[]) => any>(),
  translateOnly: vi.fn<(...args: any[]) => any>(),
}))

vi.mock("@/utils/config/storage", () => ({ getLocalConfig: mocks.getLocalConfig }))
vi.mock("@/utils/crypto-polyfill", () => ({ getRandomUUID: () => "retry-walk" }))
vi.mock("../node-manipulation", () => ({
  translateNodesBilingualMode: mocks.translateBilingual,
  translateNodeTranslationOnlyMode: mocks.translateOnly,
}))
vi.mock("../translation-progress", () => ({
  discardFailedTranslationUnit: mocks.discardFailure,
  resolveFailedTranslationUnit: mocks.resolveFailure,
}))

function connectedText(value: string): Text {
  const paragraph = document.createElement("p")
  const text = document.createTextNode(value)
  paragraph.append(text)
  document.body.append(paragraph)
  return text
}

describe("retry failed translations", () => {
  beforeEach(() => {
    document.body.innerHTML = ""
    clearFailedTranslationUnits()
    vi.clearAllMocks()
    mocks.getLocalConfig.mockResolvedValue(DEFAULT_CONFIG)
    mocks.translateBilingual.mockResolvedValue(undefined)
    mocks.translateOnly.mockResolvedValue(undefined)
  })

  it("retries one registered paragraph through the current bilingual mode", async () => {
    const text = connectedText("source")
    const failure = registerFailedTranslationUnit([text], { kind: "network" })

    await expect(retryFailedTranslationUnit(failure.id)).resolves.toBe(true)

    expect(mocks.resolveFailure).toHaveBeenCalledOnce()
    expect(mocks.translateBilingual).toHaveBeenCalledWith([text], "retry-walk", DEFAULT_CONFIG)
    expect(getFailedTranslationUnitCount()).toBe(0)
  })

  it("retries all connected failures without touching successful paragraphs", async () => {
    const first = connectedText("first")
    const second = connectedText("second")
    registerFailedTranslationUnit([first], { kind: "provider" })
    registerFailedTranslationUnit([second], { kind: "rateLimit" })

    await expect(retryAllFailedTranslationUnits()).resolves.toBe(2)

    expect(mocks.translateBilingual).toHaveBeenCalledTimes(2)
    expect(mocks.resolveFailure).toHaveBeenCalledTimes(2)
    expect(getFailedTranslationUnitCount()).toBe(0)
  })

  it("drops stale failures whose source nodes left the page", async () => {
    const text = document.createTextNode("detached")
    const failure = registerFailedTranslationUnit([text], { kind: "unknown" })

    await expect(retryFailedTranslationUnit(failure.id)).resolves.toBe(false)

    expect(mocks.translateBilingual).not.toHaveBeenCalled()
    expect(mocks.discardFailure).toHaveBeenCalledOnce()
    expect(getFailedTranslationUnitCount()).toBe(0)
  })
})
