// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest"
import {
  clearFailedTranslationUnits,
  getFailedTranslationUnitCount,
  getFailedTranslationUnitIds,
  registerFailedTranslationUnit,
  takeFailedTranslationUnit,
} from "../failed-translation-registry"

describe("failed translation registry", () => {
  beforeEach(() => clearFailedTranslationUnits())

  it("registers and consumes failed paragraph nodes", () => {
    const paragraph = document.createElement("p")
    const text = document.createTextNode("source")
    paragraph.append(text)
    document.body.append(paragraph)

    const entry = registerFailedTranslationUnit([text], {
      kind: "network",
      message: "The translation service could not be reached.",
    })

    expect(getFailedTranslationUnitCount()).toBe(1)
    expect(getFailedTranslationUnitIds()).toEqual([entry.id])
    expect(takeFailedTranslationUnit(entry.id)?.nodes).toEqual([text])
    expect(getFailedTranslationUnitCount()).toBe(0)
  })

  it("clears all retained DOM references when a session ends", () => {
    registerFailedTranslationUnit([document.createTextNode("one")], { kind: "unknown" })
    registerFailedTranslationUnit([document.createTextNode("two")], { kind: "unknown" })

    clearFailedTranslationUnits()

    expect(getFailedTranslationUnitCount()).toBe(0)
  })
})
