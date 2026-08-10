// @vitest-environment jsdom

import { describe, expect, it } from "vitest"
import { isInputTranslationBlocked } from "../use-input-translation"

describe("input translation safety", () => {
  it("blocks password and payment credential fields", () => {
    const password = document.createElement("input")
    password.type = "password"
    expect(isInputTranslationBlocked(password)).toBe(true)

    const card = document.createElement("input")
    card.autocomplete = "cc-number"
    expect(isInputTranslationBlocked(card)).toBe(true)
  })

  it("blocks contenteditable code editors", () => {
    const editor = document.createElement("div")
    editor.className = "monaco-editor"
    const editable = document.createElement("div")
    editable.contentEditable = "true"
    editor.append(editable)
    document.body.append(editor)

    expect(isInputTranslationBlocked(editable)).toBe(true)
  })

  it("allows ordinary text fields and rich-text editors", () => {
    const textarea = document.createElement("textarea")
    expect(isInputTranslationBlocked(textarea)).toBe(false)

    const editable = document.createElement("div")
    editable.contentEditable = "true"
    expect(isInputTranslationBlocked(editable)).toBe(false)
  })
})
