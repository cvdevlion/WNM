import { translateTextForPageTitle } from "@/utils/host/translate/translate-variants"
import { getOrCreateWebPageContext } from "@/utils/host/translate/webpage-context"
import { logger } from "@/utils/logger"
import { isTranslationCancelledError } from "@/utils/request/cancellation"

/**
 * Manages live translation and restoration of `document.title` during an
 * active top-frame page translation session. Observes the `<title>` element
 * directly plus direct-child `<head>` additions/removals so unrelated `<head>`
 * mutations do not trigger title checks.
 */
export class DocumentTitleTranslator {
  private titleObserver: MutationObserver | null = null
  private titleHeadObserver: MutationObserver | null = null
  private lastSourceTitle: string | null = null
  private lastAppliedTranslatedTitle: string | null = null
  private titleRequestVersion = 0

  constructor(private readonly isSessionActive: () => boolean) {}

  private shouldManage(): boolean {
    return window === window.top
  }

  async primeContext(shouldPrimeWebPageContext: boolean): Promise<void> {
    if (!this.shouldManage() || !shouldPrimeWebPageContext) {
      return
    }

    try {
      await getOrCreateWebPageContext()
    } catch (error) {
      logger.warn("Failed to prime webpage context before translating document title:", error)
    }
  }

  start(): void {
    if (!this.shouldManage()) {
      return
    }

    this.lastSourceTitle = document.title || ""
    this.lastAppliedTranslatedTitle = null
    this.titleRequestVersion = 0

    this.observeDocumentTitle()
    void this.syncDocumentTitle(this.lastSourceTitle)
  }

  stop(): void {
    if (!this.shouldManage()) {
      return
    }

    const currentTitle = document.title || ""
    if (currentTitle !== this.lastAppliedTranslatedTitle) {
      this.lastSourceTitle = currentTitle
    }

    if (this.titleObserver) {
      this.titleObserver.disconnect()
      this.titleObserver = null
    }
    if (this.titleHeadObserver) {
      this.titleHeadObserver.disconnect()
      this.titleHeadObserver = null
    }

    this.titleRequestVersion++

    if (this.lastSourceTitle !== null && document.title !== this.lastSourceTitle) {
      document.title = this.lastSourceTitle
    }

    this.lastSourceTitle = null
    this.lastAppliedTranslatedTitle = null
  }

  private observeTitleElement(titleElement: HTMLTitleElement | null): void {
    if (this.titleObserver) {
      this.titleObserver.disconnect()
      this.titleObserver = null
    }
    if (!titleElement) {
      return
    }
    this.titleObserver = new MutationObserver(() => {
      this.handleDocumentTitleMutation()
    })
    this.titleObserver.observe(titleElement, {
      childList: true,
      characterData: true,
      subtree: true,
    })
  }

  private observeDocumentTitle(): void {
    if (!document.head) {
      return
    }

    this.observeTitleElement(document.head.querySelector("title"))

    if (this.titleHeadObserver) {
      this.titleHeadObserver.disconnect()
    }

    this.titleHeadObserver = new MutationObserver((records) => {
      const titleElementMutated = records.some((record) =>
        [...record.addedNodes, ...record.removedNodes].some(
          (node) => node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === "TITLE",
        ),
      )
      if (!titleElementMutated) {
        return
      }
      this.observeTitleElement(document.head?.querySelector("title") ?? null)
      this.handleDocumentTitleMutation()
    })

    this.titleHeadObserver.observe(document.head, {
      childList: true,
    })
  }

  private handleDocumentTitleMutation(): void {
    if (!this.isSessionActive() || !this.shouldManage()) {
      return
    }

    const currentTitle = document.title || ""
    if (currentTitle === this.lastSourceTitle || currentTitle === this.lastAppliedTranslatedTitle) {
      return
    }

    this.lastSourceTitle = currentTitle
    void this.syncDocumentTitle(currentTitle)
  }

  private async syncDocumentTitle(sourceTitle: string): Promise<void> {
    if (!sourceTitle.trim() || !this.isSessionActive() || !this.shouldManage()) {
      return
    }

    const requestVersion = ++this.titleRequestVersion

    try {
      const translatedTitle = await translateTextForPageTitle(sourceTitle)
      if (!this.isSessionActive() || requestVersion !== this.titleRequestVersion) {
        return
      }

      const nextTitle = translatedTitle || sourceTitle
      this.lastAppliedTranslatedTitle = nextTitle

      if (document.title === nextTitle) {
        return
      }

      document.title = nextTitle
    } catch (error) {
      if (isTranslationCancelledError(error)) return
      if (requestVersion === this.titleRequestVersion) {
        logger.warn("Failed to translate document title:", error)
      }
    }
  }
}
