import type { WebPageContext } from "@/types/content"
import { getDocumentDescription } from "@/utils/content/metadata"
import { truncateWebPageContent } from "./webpage-content"

export interface CachedWebPageContext extends WebPageContext {
  url: string
  webContent: string
}

const SKIPPED_CONTEXT_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TEMPLATE",
  "SVG",
  "NAV",
  "FOOTER",
  "ASIDE",
  "IFRAME",
  "CANVAS",
  "AUDIO",
  "VIDEO",
])

const BLOCK_BREAK_TAGS = new Set([
  "P",
  "DIV",
  "SECTION",
  "ARTICLE",
  "MAIN",
  "HEADER",
  "LI",
  "BLOCKQUOTE",
  "PRE",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "TR",
  "BR",
])

let cachedWebPageContext: CachedWebPageContext | null = null
let pendingContextUrl: string | null = null
let pendingContextPromise: Promise<CachedWebPageContext | null> | null = null

function findPrimaryContentRoot(doc: Document): Element | null {
  return (
    doc.querySelector("article") ??
    doc.querySelector("main") ??
    doc.querySelector('[role="main"]') ??
    doc.body
  )
}

/**
 * Lightweight semantic DOM text extractor used to supply page context to LLMs.
 * Avoids cloning `documentElement.outerHTML` or bundling heavy HTML-to-Markdown
 * libraries into every content script.
 */
function extractWebpageContent(doc: Document): string {
  const root = findPrimaryContentRoot(doc)
  if (!root) return ""

  const chunks: string[] = []
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent?.replace(/\s+/g, " ").trim()
      if (text) chunks.push(text)
      return
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return
    const el = node as Element
    if (SKIPPED_CONTEXT_TAGS.has(el.tagName)) return
    if (el.getAttribute("aria-hidden") === "true" || el.hasAttribute("hidden")) return

    const isBlock = BLOCK_BREAK_TAGS.has(el.tagName)
    if (isBlock && chunks.length > 0 && chunks[chunks.length - 1] !== "\n") {
      chunks.push("\n")
    }

    for (const child of el.childNodes) {
      walk(child)
    }

    if (isBlock && chunks.length > 0 && chunks[chunks.length - 1] !== "\n") {
      chunks.push("\n")
    }
  }

  walk(root)
  const extracted = chunks
    .join(" ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()

  return extracted || doc.body?.textContent?.trim() || ""
}

export async function getOrCreateWebPageContext(): Promise<CachedWebPageContext | null> {
  if (typeof window === "undefined" || typeof document === "undefined") return null

  const currentUrl = window.location.href
  if (cachedWebPageContext?.url === currentUrl) {
    return cachedWebPageContext
  }

  if (pendingContextPromise && pendingContextUrl === currentUrl) {
    return pendingContextPromise
  }

  pendingContextUrl = currentUrl
  pendingContextPromise = Promise.resolve().then(() => {
    const context: CachedWebPageContext = {
      url: currentUrl,
      webTitle: document.title || "",
      webDescription: getDocumentDescription(document),
      webContent: truncateWebPageContent(extractWebpageContent(document)),
    }
    cachedWebPageContext = context
    return context
  })

  try {
    return await pendingContextPromise
  } finally {
    if (pendingContextUrl === currentUrl) {
      pendingContextUrl = null
      pendingContextPromise = null
    }
  }
}
