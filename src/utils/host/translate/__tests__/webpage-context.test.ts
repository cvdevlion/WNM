// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest"

describe("getOrCreateWebPageContext", () => {
  beforeEach(() => {
    vi.resetModules()
    document.head.innerHTML = ""
    document.body.innerHTML = ""
    document.title = ""
    window.history.replaceState({}, "", "/article")
  })

  it("extracts primary article content while skipping scripts, styles, and navigation", async () => {
    document.head.innerHTML = '<meta name="description" content="Article summary description">'
    document.title = "Sample Article"
    document.body.innerHTML = `
      <nav>Site Navigation</nav>
      <article>
        <h1>Main Heading</h1>
        <p>First paragraph of content.</p>
        <script>window.__ignored = true;</script>
        <style>.hidden { display: none; }</style>
        <p>Second paragraph of content.</p>
      </article>
      <footer>Copyright footer</footer>
    `

    const { getOrCreateWebPageContext } = await import("../webpage-context")
    const context = await getOrCreateWebPageContext()

    expect(context).toEqual({
      url: window.location.href,
      webTitle: "Sample Article",
      webDescription: "Article summary description",
      webContent: expect.stringContaining("First paragraph of content."),
    })
    expect(context?.webContent).toContain("Second paragraph of content.")
    expect(context?.webContent).not.toContain("Site Navigation")
    expect(context?.webContent).not.toContain("window.__ignored")
    expect(context?.webContent).not.toContain("Copyright footer")
  })

  it("caches per URL and refreshes when URL changes", async () => {
    document.title = "First Page"
    document.body.innerHTML = "<main><p>First page body</p></main>"

    const { getOrCreateWebPageContext } = await import("../webpage-context")
    const first = await getOrCreateWebPageContext()
    const cached = await getOrCreateWebPageContext()
    expect(cached).toBe(first)

    window.history.replaceState({}, "", "/article-2")
    document.title = "Second Page"
    document.body.innerHTML = "<main><p>Second page body</p></main>"

    const second = await getOrCreateWebPageContext()
    expect(second).not.toBe(first)
    expect(second?.webTitle).toBe("Second Page")
    expect(second?.webContent).toContain("Second page body")
  })
})
