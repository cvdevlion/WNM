// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import { sanitizeTranslatedHtml } from "../sanitize-html"

describe("sanitizeTranslatedHtml", () => {
  it("preserves safe inline formatting and normal links", () => {
    const input = 'Hello <strong>world</strong> with <a href="https://example.com" title="ok">link</a><br><em>note</em>'
    const output = sanitizeTranslatedHtml(input, document)
    expect(output).toContain("<strong>world</strong>")
    expect(output).toContain('href="https://example.com"')
    expect(output).toContain("<em>note</em>")
  })

  it("removes script, iframe, style, object, embed, and form tags", () => {
    const input =
      'Safe<script>alert(1)</script><iframe src="https://evil.test"></iframe><style>body{display:none}</style><object></object><embed><form action="https://evil.test"><input></form>Text'
    const output = sanitizeTranslatedHtml(input, document)
    expect(output).toBe("SafeText")
  })

  it("strips inline event handlers and dangerous URI schemes", () => {
    const input =
      '<img src="x" onerror="alert(1)"><a href="java\tscript:alert(1)" onclick="evil()">click</a><a href="data:text/html,<script>alert(1)</script>">data</a>'
    const output = sanitizeTranslatedHtml(input, document)
    expect(output).not.toContain("onerror")
    expect(output).not.toContain("onclick")
    expect(output).not.toContain("javascript:")
    expect(output).not.toContain("data:text/html")
    expect(output).toContain(">click</a>")
  })

  it("returns plain text untouched without DOM parsing overhead", () => {
    expect(sanitizeTranslatedHtml("Plain translated text 123", document)).toBe(
      "Plain translated text 123",
    )
  })
})
