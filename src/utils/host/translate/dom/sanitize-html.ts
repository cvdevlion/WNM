const BLOCKED_TAGS = new Set([
  "SCRIPT",
  "IFRAME",
  "FRAME",
  "FRAMESET",
  "OBJECT",
  "EMBED",
  "APPLET",
  "STYLE",
  "LINK",
  "META",
  "BASE",
  "BASEFONT",
  "FORM",
  "NOSCRIPT",
  "TEMPLATE",
  "FOREIGNOBJECT",
])

const URL_ATTRIBUTES = new Set([
  "href",
  "src",
  "xlink:href",
  "action",
  "formaction",
  "poster",
  "background",
])

// Strip control characters and whitespace before inspecting protocol schemes
// so obfuscations like "java\tscript:" or "&#x09;javascript:" cannot slip past.
function isDangerousUrl(value: string): boolean {
  // eslint-disable-next-line no-control-regex
  const normalized = value.replace(/[\u0000-\u0020]+/g, "").toLowerCase()
  return (
    normalized.startsWith("javascript:") ||
    normalized.startsWith("vbscript:") ||
    normalized.startsWith("data:text/html") ||
    normalized.startsWith("data:image/svg+xml") ||
    normalized.startsWith("data:application/xhtml+xml")
  )
}

function sanitizeNodeTree(root: DocumentFragment | Element): void {
  let child = root.firstChild
  while (child) {
    const next = child.nextSibling
    if (child.nodeType === Node.ELEMENT_NODE) {
      const element = child as Element
      const tagName = element.tagName.toUpperCase()
      if (BLOCKED_TAGS.has(tagName)) {
        element.remove()
        child = next
        continue
      }

      // Copy attribute list before mutating
      for (const attr of [...element.attributes]) {
        const nameLower = attr.name.toLowerCase()
        if (nameLower.startsWith("on") || nameLower === "srcdoc") {
          element.removeAttribute(attr.name)
          continue
        }
        if (URL_ATTRIBUTES.has(nameLower) && isDangerousUrl(attr.value)) {
          element.removeAttribute(attr.name)
        }
      }

      sanitizeNodeTree(element)
    } else if (child.nodeType === Node.COMMENT_NODE) {
      child.remove()
    }
    child = next
  }
}

/**
 * Sanitizes HTML returned by a translation provider (e.g. DeepLX HTML mode)
 * before inserting it into the host page DOM. Uses an inert `<template>`
 * element so untrusted markup never executes scripts or triggers network loads
 * during parsing.
 */
export function sanitizeTranslatedHtml(html: string, ownerDoc: Document = document): string {
  if (!html || !html.includes("<")) {
    return html
  }

  const template = ownerDoc.createElement("template")
  template.innerHTML = html
  sanitizeNodeTree(template.content)
  return template.innerHTML
}
