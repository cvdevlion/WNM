/**
 * The upstream ebook bridge is intentionally disabled. 汪中王 does not ship an
 * official reader website, so registering the bridge would retain an unused
 * dependency on upstream origins in every page's content script.
 */
export function setupExternalSelectionSource(): (() => void) | null {
  return null
}
