import { afterEach, describe, expect, it, vi } from "vitest"
import {
  beginPageTranslationProgress,
  beginTranslationUnit,
  discardFailedTranslationUnit,
  endPageTranslationProgress,
  finishTranslationUnit,
  markPageTranslationScanComplete,
  resolveFailedTranslationUnit,
} from "../translation-progress"

describe("page translation progress", () => {
  afterEach(() => {
    endPageTranslationProgress()
    vi.useRealTimers()
  })

  it("moves from scanning through translating to complete", () => {
    vi.useFakeTimers()
    const report = vi.fn<(state: unknown) => void>()
    beginPageTranslationProgress(report)

    const first = beginTranslationUnit()
    const second = beginTranslationUnit()
    finishTranslationUnit(first, "success")
    finishTranslationUnit(second, "success")

    expect(report.mock.calls.at(-1)?.[0]).toMatchObject({
      status: "completed",
      progress: { total: 2, completed: 2, failed: 0, active: 0 },
    })
  })

  it("reports partial completion when a paragraph fails", () => {
    const report = vi.fn<(state: unknown) => void>()
    beginPageTranslationProgress(report)
    const first = beginTranslationUnit()
    const second = beginTranslationUnit()

    finishTranslationUnit(first, "success")
    finishTranslationUnit(second, "failed")

    expect(report.mock.calls.at(-1)?.[0]).toMatchObject({
      status: "partial",
      progress: { total: 2, completed: 2, failed: 1, active: 0 },
    })
  })

  it("clears the failed count before retrying a registered paragraph", () => {
    const report = vi.fn<(state: unknown) => void>()
    beginPageTranslationProgress(report)
    const token = beginTranslationUnit()
    finishTranslationUnit(token, "failed", {
      kind: "authentication",
      message: "Translation service authentication failed.",
      statusCode: 401,
    })

    resolveFailedTranslationUnit()

    expect(report.mock.calls.at(-1)?.[0]).toMatchObject({
      status: "translating",
      error: undefined,
      progress: { total: 1, completed: 1, failed: 0, active: 0 },
    })

    const retry = beginTranslationUnit()
    finishTranslationUnit(retry, "success")

    expect(report.mock.calls.at(-1)?.[0]).toMatchObject({
      status: "completed",
      error: undefined,
      progress: { total: 1, completed: 1, failed: 0, active: 0 },
    })
  })

  it("removes stale failed paragraphs from the unique-unit totals", () => {
    const report = vi.fn<(state: unknown) => void>()
    beginPageTranslationProgress(report)
    const token = beginTranslationUnit()
    finishTranslationUnit(token, "failed", { kind: "unknown" })

    discardFailedTranslationUnit()

    expect(report.mock.calls.at(-1)?.[0]).toMatchObject({
      status: "completed",
      progress: { total: 0, completed: 0, failed: 0, active: 0 },
    })
  })

  it("marks an empty scanned page complete", () => {
    const report = vi.fn<(state: unknown) => void>()
    beginPageTranslationProgress(report)
    markPageTranslationScanComplete()

    expect(report.mock.calls.at(-1)?.[0]).toMatchObject({
      status: "completed",
      progress: { total: 0, completed: 0, failed: 0, active: 0 },
    })
  })
})
