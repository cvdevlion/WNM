import type { Config } from "@/types/config/config"
import { isLLMProviderConfig } from "@/types/config/provider"
import { getLocalConfig } from "@/utils/config/storage"
import {
  CONTENT_WRAPPER_CLASS,
  REACT_SHADOW_HOST_CLASS,
  SPINNER_CLASS,
} from "@/utils/constants/dom-labels"
import { resolveProviderConfig } from "@/utils/constants/feature-providers"
import {
  GIANT_PARAGRAPH_MAX_SPLIT_DEPTH,
  GIANT_PARAGRAPH_SPLIT_MIN_VIEWPORT_PX,
  GIANT_PARAGRAPH_SPLIT_VIEWPORT_MULTIPLIER,
} from "@/utils/constants/translate"
import { getRandomUUID } from "@/utils/crypto-polyfill"
import {
  hasNoWalkAncestor,
  isHTMLElement,
  isWalkBlockedElement as isWalkBlockedElementFilter,
} from "@/utils/host/dom/filter"
import { walkAndLabelElement, walkAndLabelElementChunked } from "@/utils/host/dom/traversal"
import {
  findStaleBilingualLayoutSource,
  findStaleTranslationOnlyAnchor,
  getBilingualTranslationStateForWrapper,
  wasCharacterDataChangeExtensionDriven,
  wasNodeRemovedByExtension,
} from "@/utils/host/translate/core/translation-state"
import { canSplitParagraphIntoDescendants } from "@/utils/host/translate/dom/paragraph-segmentation"
import {
  removeAllTranslatedWrapperNodes,
  translateNodes,
  translateNodesBilingualMode,
  translateWalkedElement,
} from "@/utils/host/translate/node-manipulation"
import { validateTranslationConfigAndToast } from "@/utils/host/translate/translate-text"
import {
  beginPageTranslationProgress,
  endPageTranslationProgress,
  markPageTranslationScanComplete,
} from "@/utils/host/translate/translation-progress"
import { clearFailedTranslationUnits } from "@/utils/host/translate/failed-translation-registry"
import {
  beginPageTranslationSession,
  endPageTranslationSession,
} from "@/utils/host/translate/translation-session"
import { cancelSpinnerAnimation } from "@/utils/host/translate/ui/spinner"
import { ensureSiteRuleCSS, removeSiteRuleCSS } from "@/utils/host/translate/ui/style-injector"
import { logger } from "@/utils/logger"
import { sendMessage } from "@/utils/message"
import { removeReactShadowHost } from "@/utils/react-shadow-host/create-shadow-host"
import { createWorkPacer } from "@/utils/scheduler"
import { getEffectiveSiteRule } from "@/utils/site-rules/effective"
import { DocumentTitleTranslator } from "./document-title-translator"
import { RetranslationBudgetTracker } from "./retranslation-budget"
import { registerFourFingerTouchTrigger } from "./touch-gesture-controller"

type SimpleIntersectionOptions = Omit<IntersectionObserverInit, "threshold"> & {
  threshold?: number
}

interface IPageTranslationManager {
  /**
   * Indicates whether the page translation is currently active
   */
  readonly isActive: boolean

  /**
   * Starts the automatic page translation functionality
   * Registers observers, touch triggers and set storage
   */
  start: () => Promise<void>

  /**
   * Stops the automatic page translation functionality
   * Cleans up all observers and removes translated content and set storage.
   * Pass `userInitiated` when the stop comes from a user surface (shortcut,
   * touch gesture, popup/floating-button toggle) so the background records
   * the refusal and auto-translation stops re-enabling the page (#2011).
   */
  stop: (options?: { userInitiated?: boolean }) => void

  /**
   * Rebuilds translated DOM after a display-mode change without publishing an
   * intermediate disabled state. Translation requests are served from the
   * existing cache when the source text and language pair are unchanged.
   */
  restartForModeChange: () => Promise<void>

  /**
   * Re-resolves the site rule for the current URL and swaps injected CSS in
   * place. Called on same-origin in-document route changes, where the live
   * session and wrappers stay mounted and the MutationObserver walks the new
   * route's DOM under the new URL's rule.
   *
   * Known tradeoff: site rules are path-scoped in more than CSS (selectors,
   * thresholds), and DOM that persists unchanged across the route keeps the
   * walk decisions made under the previous URL's rule. Accepted — the
   * alternative is the tear-down/re-walk flash this method exists to avoid.
   */
  refreshSiteRuleCSS: () => Promise<void>

  /**
   * Registers page translation triggers
   */
  registerPageTranslationTriggers: () => () => void
}

export class PageTranslationManager implements IPageTranslationManager {
  /** Max synchronous passes of the retranslation loop per invocation. */
  private static readonly MAX_REFRESH_PASSES = 3
  private static readonly DEFAULT_INTERSECTION_OPTIONS: SimpleIntersectionOptions = {
    root: null,
    rootMargin: "600px",
    threshold: 0.1,
  }

  private isPageTranslating: boolean = false
  private isStarting: boolean = false
  private intersectionObserver: IntersectionObserver | null = null
  private mutationObservers: Array<{ observer: MutationObserver; targetRef: WeakRef<Node> }> = []
  private observedMutationRoots = new WeakSet<Node>()
  private walkId: string | null = null
  private intersectionOptions: IntersectionObserverInit
  private walkBlockedElementsCache = new WeakSet<HTMLElement>()
  private refreshingTranslatedSources = new WeakSet<HTMLElement>()
  private translatedSourceMutationVersions = new WeakMap<HTMLElement, number>()
  private retranslationBudgetTracker = new RetranslationBudgetTracker()
  private translationSessionVersion = 0
  /** Pending initial chunked walk; mutation handling serializes behind it. */
  private initialWalkDone: Promise<void> | null = null
  private titleTranslator = new DocumentTitleTranslator(() => this.isPageTranslating)

  constructor(intersectionOptions: SimpleIntersectionOptions = {}) {
    if (intersectionOptions.threshold !== undefined) {
      if (intersectionOptions.threshold < 0 || intersectionOptions.threshold > 1) {
        throw new Error("IntersectionObserver threshold must be between 0 and 1")
      }
    }

    this.intersectionOptions = {
      ...PageTranslationManager.DEFAULT_INTERSECTION_OPTIONS,
      ...intersectionOptions,
    }
  }

  get isActive(): boolean {
    return this.isPageTranslating
  }

  async start(): Promise<void> {
    if (this.isPageTranslating || this.isStarting) {
      console.warn("PageTranslationManager is already active")
      return
    }

    this.isStarting = true
    try {
      const config = await getLocalConfig()
      if (!config) {
        console.warn("Config is not initialized")
        return
      }

      if (
        !validateTranslationConfigAndToast({
          providersConfig: config.providersConfig,
          translate: config.translate,
          language: config.language,
        })
      ) {
        return
      }

      const providerConfig = resolveProviderConfig(config, "translate")

      await sendMessage("setAndNotifyPageTranslationStateChangedByManager", {
        enabled: true,
        url: window.location.href,
      })

      this.isPageTranslating = true
      this.translationSessionVersion += 1

      beginPageTranslationSession()
      if (window === window.top) {
        clearFailedTranslationUnits()
        beginPageTranslationProgress((state) => {
          void sendMessage("reportPageTranslationProgress", state).catch((error) =>
            logger.warn("Failed to report page translation progress", error),
          )
        })
      }

      const siteRule = getEffectiveSiteRule(config, window.location.href)
      if (siteRule.injectedCss) {
        void ensureSiteRuleCSS(document, siteRule.injectedCss)
      }

      await this.titleTranslator.primeContext(
        config.translate.enableAIContentAware && isLLMProviderConfig(providerConfig),
      )
      this.titleTranslator.start()

      // Listen to existing elements when they enter the viewport
      const walkId = getRandomUUID()
      this.walkId = walkId
      this.intersectionObserver = new IntersectionObserver((entries, observer) => {
        const targets: HTMLElement[] = []
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          observer.unobserve(entry.target)
          if (isHTMLElement(entry.target) && !entry.target.closest(`.${CONTENT_WRAPPER_CLASS}`)) {
            targets.push(entry.target)
          }
        }
        if (targets.length === 0) return
        void (async () => {
          // One config read per callback batch — a dense first intersection
          // can deliver hundreds of entries at once (#1881).
          const currentConfig = await getLocalConfig()
          if (!currentConfig) {
            logger.error("Global config is not initialized")
            return
          }
          if (this.walkId !== walkId) return
          // One shared pacer bounds the batch's synchronous expansion work;
          // the liveness check stops paced expansion promptly if the user
          // cancels mid-flight (#1881).
          const pacer = createWorkPacer()
          const isWalkCurrent = () => this.walkId === walkId
          for (const target of targets) {
            void translateWalkedElement(target, walkId, currentConfig, false, pacer, isWalkCurrent)
          }
        })()
      }, this.intersectionOptions)

      // Observe mutations BEFORE the chunked walk: page JS runs between walk
      // slices, and records emitted meanwhile must not be lost. The walk only
      // writes data-read-frog-* attributes, which this observer's
      // attributeFilter never reports, so this creates no feedback loop.
      //
      // Root the observer at documentElement, NOT body: routers like Turbo
      // Drive replace the body NODE itself on every visit, and an observer
      // bound to the old body goes permanently blind — the soft URL-change
      // path (refreshSiteRuleCSS) intentionally never re-attaches observers.
      // On documentElement the swap itself surfaces as a childList record
      // with addedNodes=[newBody], which walks the new body like any other
      // inserted subtree.
      this.observeMutations(document.documentElement)

      // Label existing elements in time-sliced chunks (walkability caching is
      // handled by the walk's onBlockedElement callback). Start at
      // documentElement so pre-existing reader roots mounted beside body are
      // included as well as ordinary body content.
      const initialWalk = this.observeTopLevelParagraphs(document.documentElement, config, {
        chunked: true,
      })
      this.initialWalkDone = initialWalk
      try {
        await initialWalk
        if (window === window.top) markPageTranslationScanComplete()
      } finally {
        // A newer start() may already have installed a newer walk's promise.
        if (this.initialWalkDone === initialWalk) {
          this.initialWalkDone = null
        }
      }
    } finally {
      this.isStarting = false
    }
  }

  stop(options?: { userInitiated?: boolean }): void {
    this.stopInternal({ notify: true, userInitiated: options?.userInitiated })
  }

  async restartForModeChange(): Promise<void> {
    if (!this.isPageTranslating) return

    // A mode switch is still one continuous user-visible translation session:
    // avoid broadcasting enabled=false between teardown and the cached
    // rebuild, which would make the popup briefly jump back to "original".
    this.stopInternal({ notify: false })
    await this.start()
  }

  async refreshSiteRuleCSS(): Promise<void> {
    // Never tear down wrappers / observers on a route change. A full
    // stop→start flash is what users see as "translations disappear then
    // reappear" on SPA clicks — and both Navigation API events fire
    // synchronously inside pushState, BEFORE the router swaps the DOM, so a
    // teardown here always hits the still-visible previous page. New route
    // content is walked via the existing MutationObserver instead.
    if (!this.isPageTranslating) return
    const config = await getLocalConfig()
    if (!config || !this.isPageTranslating) return

    const siteRule = getEffectiveSiteRule(config, window.location.href)
    if (siteRule.injectedCss) {
      // ensureSiteRuleCSS replaces the existing sheet's contents in place —
      // no remove-first, which would leave a gap with no site CSS applied
      // and flash layout on rules that exist to pin it (e.g. cnbc.com).
      void ensureSiteRuleCSS(document, siteRule.injectedCss)
    } else {
      removeSiteRuleCSS(document)
    }
  }

  private stopInternal({
    notify,
    userInitiated,
  }: {
    notify: boolean
    userInitiated?: boolean
  }): void {
    if (!this.isPageTranslating) {
      console.warn("PageTranslationManager is already inactive")
      return
    }

    if (notify) {
      void sendMessage("setAndNotifyPageTranslationStateChangedByManager", {
        enabled: false,
        url: window.location.href,
        userInitiated,
      })
    }

    // Drain this session's queued/in-flight requests in the background —
    // without this, a long page keeps burning network/CPU/quota for minutes
    // after the user cancels (#1881). Fire-and-forget: the synchronous DOM
    // cleanup below finishes long before any rejection lands.
    const endedSessionId = endPageTranslationSession()
    if (endedSessionId) {
      void sendMessage("cancelPageTranslationRequests", { sessionId: endedSessionId }).catch(
        (error) => logger.warn("Failed to cancel pending translation requests", error),
      )
    }

    this.isPageTranslating = false
    if (window === window.top) {
      clearFailedTranslationUnits()
      endPageTranslationProgress()
    }
    this.translationSessionVersion += 1
    this.walkId = null
    this.walkBlockedElementsCache = new WeakSet()
    this.refreshingTranslatedSources = new WeakSet()
    this.translatedSourceMutationVersions = new WeakMap()
    this.retranslationBudgetTracker.reset()
    this.titleTranslator.stop()

    if (this.intersectionObserver) {
      this.intersectionObserver.disconnect()
      this.intersectionObserver = null
    }
    this.mutationObservers.forEach(({ observer }) => observer.disconnect())
    this.mutationObservers = []
    this.observedMutationRoots = new WeakSet()

    removeSiteRuleCSS(document)
    removeAllTranslatedWrapperNodes()
  }

  registerPageTranslationTriggers(): () => void {
    return registerFourFingerTouchTrigger(() => {
      if (this.isPageTranslating) {
        this.stop({ userInitiated: true })
      } else {
        void this.start()
      }
    })
  }

  private async observeTopLevelParagraphs(
    container: HTMLElement,
    existingConfig?: Config,
    options: { chunked?: boolean } = {},
  ): Promise<void> {
    const observer = this.intersectionObserver
    // Capture locals: this method awaits, and `this.walkId` may belong to a
    // newer session by the time an await resumes.
    const walkId = this.walkId
    if (!walkId || !observer) return

    const config = existingConfig ?? (await getLocalConfig())
    if (!config) {
      logger.error("Global config is not initialized")
      return
    }
    if (this.walkId !== walkId) return

    // Skip if container has an ancestor that should not be walked into
    if (hasNoWalkAncestor(container, config)) return

    const onBlockedElement = (element: HTMLElement) => {
      this.walkBlockedElementsCache.add(element)
    }
    if (options.chunked) {
      const result = await walkAndLabelElementChunked(container, walkId, config, {
        onBlockedElement,
        shouldContinue: () => this.isPageTranslating && this.walkId === walkId,
      })
      if (result === null || this.walkId !== walkId) return
    } else {
      walkAndLabelElement(container, walkId, config, { onBlockedElement })
    }

    // if container itself has paragraph and the id
    if (
      container.hasAttribute("data-read-frog-paragraph") &&
      container.getAttribute("data-read-frog-walked") === walkId
    ) {
      this.observeParagraphUnit(container, walkId, config, 0)
      return
    }

    const paragraphs = this.collectParagraphElementsDeep(container, walkId)
    const topLevelParagraphs = paragraphs.filter((el) => {
      const ancestor = el.parentElement?.closest("[data-read-frog-paragraph]")
      // keep it if either:
      //  • no paragraph ancestor at all, or
      //  • the ancestor is *not* inside container
      return !ancestor || !container.contains(ancestor)
    })
    topLevelParagraphs.forEach((el) => this.observeParagraphUnit(el, walkId, config, 0))
  }

  /**
   * Observe a paragraph as one lazy-translation unit — unless it is so tall
   * that its first intersection would expand into (nearly) the whole page at
   * once. docs.docker.com labels its entire flat 185k-px <article> as ONE
   * paragraph (inline <em> dates are direct children), which defeated
   * viewport gating and enqueued 5k+ paragraphs instantly (#1881). Giant
   * paragraphs are split: their next-level descendant paragraphs are observed
   * individually instead.
   *
   * Known tradeoff: direct inline children of a split giant (e.g. those date
   * <em>s) are not covered by any observed unit and stay untranslated. Stray
   * standalone inlines in a >3-viewport flat container are rare, and
   * numeric-only text is skipped by the pipeline anyway.
   *
   * Exception: a newline-preserving flow container is never split into
   * inline descendants — see canSplitParagraphIntoDescendants.
   */
  private observeParagraphUnit(
    element: HTMLElement,
    walkId: string,
    config: Config,
    depth: number,
  ): void {
    const observer = this.intersectionObserver
    if (!observer) return

    const maxUnitHeight =
      Math.max(window.innerHeight, GIANT_PARAGRAPH_SPLIT_MIN_VIEWPORT_PX) *
      GIANT_PARAGRAPH_SPLIT_VIEWPORT_MULTIPLIER
    if (
      depth >= GIANT_PARAGRAPH_MAX_SPLIT_DEPTH ||
      element.getBoundingClientRect().height <= maxUnitHeight
    ) {
      observer.observe(element)
      return
    }

    const innerTopLevelParagraphs = this.collectParagraphElementsDeep(element, walkId).filter(
      (paragraph) => {
        if (paragraph === element) return false
        const ancestor = paragraph.parentElement?.closest("[data-read-frog-paragraph]")
        // Keep only paragraphs whose nearest paragraph ancestor is the giant
        // itself (or that have none inside it, e.g. across shadow roots).
        return !ancestor || ancestor === element || !element.contains(ancestor)
      },
    )
    if (innerTopLevelParagraphs.length === 0) {
      // Unsplittable giant (no nested paragraphs) — observe it whole.
      observer.observe(element)
      return
    }
    if (
      config.translate.mode === "bilingual" &&
      !canSplitParagraphIntoDescendants(element, innerTopLevelParagraphs, config)
    ) {
      // A newline-preserving flow (X note tweet: pre-wrap div of inline
      // rich-text <span> paragraphs,
      // https://x.com/davidjpark96/status/1789773192435060737) must not be
      // split — per-span observation translates each span as one blob at the
      // span's end instead of interleaving per blank-line paragraph. Observed
      // whole, the div-level virtual-paragraph plan segments it correctly.
      // Bilingual only: translationOnly has no virtual-paragraph plan, swaps
      // text in place (no blob-at-span-end problem), and would lose viewport
      // gating plus batch one giant request if observed whole.
      observer.observe(element)
      return
    }
    for (const paragraph of innerTopLevelParagraphs) {
      this.observeParagraphUnit(paragraph, walkId, config, depth + 1)
    }
  }

  /**
   * Recursively collect elements with paragraph attributes from shadow roots and iframes
   */
  private collectParagraphElementsDeep(container: HTMLElement, walkId: string): HTMLElement[] {
    const result: HTMLElement[] = []

    const collectFromContainer = (root: HTMLElement | Document | ShadowRoot) => {
      const elements = root.querySelectorAll<HTMLElement>(
        `[data-read-frog-paragraph][data-read-frog-walked="${CSS.escape(walkId)}"]`,
      )
      result.push(...[...elements])
    }

    const traverseElement = (element: HTMLElement) => {
      if (element.shadowRoot) {
        collectFromContainer(element.shadowRoot)
        for (const child of element.shadowRoot.children) {
          if (child instanceof HTMLElement) {
            traverseElement(child)
          }
        }
      }

      for (const child of element.children) {
        if (child instanceof HTMLElement) {
          traverseElement(child)
        }
      }
    }

    collectFromContainer(container)
    traverseElement(container)

    return result
  }

  /**
   * Track the same blocked states that the traversal skips, so hidden accordion
   * panels can be re-walked when the site reveals an existing subtree.
   */
  private isWalkBlockedElement(element: HTMLElement, config: Config): boolean {
    return isWalkBlockedElementFilter(element, config)
  }

  /**
   * Handle attribute changes and only trigger observation
   * when element transitions from blocked to walkable.
   */
  private didChangeToWalkable(element: HTMLElement, config: Config): boolean {
    const wasWalkBlocked = this.walkBlockedElementsCache.has(element)
    const isWalkBlockedNow = this.isWalkBlockedElement(element, config)

    // Update cache with current state
    if (isWalkBlockedNow) {
      this.walkBlockedElementsCache.add(element)
    } else {
      this.walkBlockedElementsCache.delete(element)
    }

    return wasWalkBlocked && !isWalkBlockedNow
  }

  /**
   * Disconnect and drop MutationObservers whose target roots were removed from
   * the DOM (common in SPAs mounting/unmounting Shadow DOM widgets).
   */
  private pruneDisconnectedMutationObservers(): void {
    if (this.mutationObservers.length <= 1) return

    const liveEntries: Array<{ observer: MutationObserver; targetRef: WeakRef<Node> }> = []
    for (const entry of this.mutationObservers) {
      const target = entry.targetRef.deref()
      if (!target || !target.isConnected) {
        entry.observer.disconnect()
      } else {
        liveEntries.push(entry)
      }
    }
    this.mutationObservers = liveEntries
  }

  /**
   * Start observing mutations for a container and all its shadow roots
   */
  private observeMutations(container: HTMLElement): void {
    this.pruneDisconnectedMutationObservers()
    // Dynamic pages re-add the same subtrees repeatedly; without dedup every
    // re-added shadow host gained a duplicate subtree observer (#1831).
    if (!this.observedMutationRoots.has(container)) {
      this.observedMutationRoots.add(container)
      const mutationObserver = new MutationObserver((records) => {
        void this.handleMutationRecords(records)
      })

      mutationObserver.observe(container, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["style", "class", "hidden", "aria-hidden"],
      })

      this.mutationObservers.push({
        observer: mutationObserver,
        targetRef: new WeakRef(container),
      })
    }
    this.observeIsolatedDescendantsMutations(container)
  }

  private static readonly SELF_NODE_CLASSES = [
    CONTENT_WRAPPER_CLASS,
    REACT_SHADOW_HOST_CLASS,
    SPINNER_CLASS,
  ]

  private isExtensionUtilityNode(node: Node): boolean {
    return (
      isHTMLElement(node) &&
      PageTranslationManager.SELF_NODE_CLASSES.some((cls) => node.classList.contains(cls))
    )
  }

  /**
   * Mutations the extension itself causes (wrapper/spinner/error-UI churn) must
   * not re-enter the staleness/traversal pipeline, or every translation becomes
   * fuel for the next retranslation (#1831). Site-driven removals of our
   * wrappers stay classified as host mutations so they retranslate once.
   */
  private isSelfInflictedRecord(record: MutationRecord): boolean {
    // Wrapper classes/styles are set before insertion and data-read-frog-*
    // labels are not observed, so attribute records are never self-caused.
    if (record.type === "attributes") return false
    // In-place swaps/restores write the site's own text nodes (no wrapper
    // ancestor); classify by the exact value the extension last wrote.
    if (record.type === "characterData" && wasCharacterDataChangeExtensionDriven(record.target)) {
      return true
    }
    const targetElement = isHTMLElement(record.target) ? record.target : record.target.parentElement
    const wrapperElement = targetElement?.closest<HTMLElement>(`.${CONTENT_WRAPPER_CLASS}`)
    if (wrapperElement) {
      // In-wrapper churn is normally our own (#1831) — but a divergence from
      // the post-insertion snapshot means the SITE rewrote our wrapper content
      // (truncation scripts like CNBC's, #1918). Those records must reach the
      // staleness walk so the budgeted retranslation repairs the wrapper. The
      // null snapshot covers the construction window and error-UI wrappers,
      // keeping their churn classified self-inflicted exactly as before.
      const state = getBilingualTranslationStateForWrapper(wrapperElement)
      return !(
        state &&
        state.wrapperTextContent !== null &&
        wrapperElement.textContent !== state.wrapperTextContent
      )
    }
    if (record.type !== "childList") return false
    const added = [...record.addedNodes]
    const removed = [...record.removedNodes]
    if (added.length === 0 && removed.length === 0) return false
    return (
      added.every((node) => this.isExtensionUtilityNode(node)) &&
      removed.every((node) => this.isExtensionUtilityNode(node) && wasNodeRemovedByExtension(node))
    )
  }

  /**
   * When the SITE removes a subtree containing our error UI or spinners, none
   * of the extension's cleanup paths run: the React root never unmounts and
   * its window.matchMedia listener + store subscription pin the detached
   * subtree forever; infinite spinner animations likewise root their targets.
   */
  private cleanupDetachedTranslationArtifacts(removedNodes: NodeList): void {
    for (const node of removedNodes) {
      if (!isHTMLElement(node) || node.isConnected) continue
      if (wasNodeRemovedByExtension(node)) continue
      if (node.classList.contains(REACT_SHADOW_HOST_CLASS)) {
        removeReactShadowHost(node)
        continue
      }
      if (!node.firstElementChild) continue
      node
        .querySelectorAll<HTMLElement>(`.${REACT_SHADOW_HOST_CLASS}`)
        .forEach((host) => removeReactShadowHost(host))
      node
        .querySelectorAll<HTMLElement>(`.${SPINNER_CLASS}`)
        .forEach((spinner) => cancelSpinnerAnimation(spinner))
    }
  }

  private async handleMutationRecords(records: MutationRecord[]): Promise<void> {
    const sessionVersion = this.translationSessionVersion
    const hostRecords: MutationRecord[] = []
    for (const record of records) {
      if (record.type === "childList") {
        this.cleanupDetachedTranslationArtifacts(record.removedNodes)
      }
      if (!this.isSelfInflictedRecord(record)) hostRecords.push(record)
    }
    if (hostRecords.length === 0) return

    // Serialize traversal-driven handling behind the initial chunked walk so
    // a mutation-path sync walk never races the sliced startup walk over the
    // same subtree. Records are static snapshots, so deferring is safe; the
    // detached-artifact cleanup above already ran promptly.
    if (this.initialWalkDone) {
      await this.initialWalkDone
      if (!this.isPageTranslating || this.translationSessionVersion !== sessionVersion) return
    }

    const staleTranslatedSources = new Set<HTMLElement>()
    for (const record of hostRecords) {
      const staleSource = findStaleBilingualLayoutSource(record.target)
      if (staleSource) staleTranslatedSources.add(staleSource)
      // In-place-swapped anchors (translationOnly): host re-renders such as an
      // expand/"show more" must retranslate, not stay in the source language.
      const staleAnchor = findStaleTranslationOnlyAnchor(record.target)
      if (staleAnchor) staleTranslatedSources.add(staleAnchor)
    }
    staleTranslatedSources.forEach((source) => {
      const nextVersion = (this.translatedSourceMutationVersions.get(source) ?? 0) + 1
      this.translatedSourceMutationVersions.set(source, nextVersion)
    })

    const needsTraversalHandling = hostRecords.some((record) => record.type !== "characterData")
    if (staleTranslatedSources.size === 0 && !needsTraversalHandling) return

    const config = await getLocalConfig()
    if (!config) {
      logger.error("Global config is not initialized")
      return
    }
    if (!this.isPageTranslating || this.translationSessionVersion !== sessionVersion) return

    for (const rec of hostRecords) {
      if (rec.type === "childList") {
        if (rec.removedNodes.length > 0) {
          this.pruneDisconnectedMutationObservers()
        }
        rec.addedNodes.forEach((node) => {
          if (isHTMLElement(node)) {
            void this.observeTopLevelParagraphs(node, config)
            this.observeIsolatedDescendantsMutations(node)
          }
        })
      } else if (this.isWalkabilityAttributeMutation(rec)) {
        const el = rec.target
        if (isHTMLElement(el) && this.didChangeToWalkable(el, config)) {
          void this.observeTopLevelParagraphs(el, config)
        }
      }
    }

    await Promise.all(
      [...staleTranslatedSources].map((source) =>
        this.retranslateChangedSource(source, config, sessionVersion),
      ),
    )
  }

  private async retranslateChangedSource(
    source: HTMLElement,
    config: Config,
    sessionVersion: number,
  ): Promise<void> {
    const walkId = this.walkId
    const refreshingSources = this.refreshingTranslatedSources
    const mutationVersions = this.translatedSourceMutationVersions
    if (
      !this.isPageTranslating ||
      this.translationSessionVersion !== sessionVersion ||
      !walkId ||
      !source.isConnected ||
      refreshingSources.has(source)
    ) {
      return
    }

    refreshingSources.add(source)
    let handledVersion = 0
    let passes = 0
    try {
      do {
        if (!this.consumeRetranslationBudget(source)) {
          // Budget exhausted: converge later instead of looping now (#1831).
          this.scheduleRetranslateRetry(source, sessionVersion)
          return
        }
        passes += 1
        handledVersion = mutationVersions.get(source) ?? 0
        if (config.translate.mode === "translationOnly") {
          // Swapped-anchor staleness: translateNodes routes to the
          // translationOnly path, which restores surviving swaps first so the
          // provider sees current host text, then re-swaps. Keyed on the MODE,
          // not on anchor-state presence — a scheduled retry must never insert
          // bilingual wrappers into a translationOnly session.
          await translateNodes([source], walkId, false, config)
        } else {
          walkAndLabelElement(source, walkId, config)
          await translateNodesBilingualMode([source], walkId, config)
        }
      } while (
        this.isPageTranslating &&
        this.translationSessionVersion === sessionVersion &&
        this.walkId === walkId &&
        source.isConnected &&
        (mutationVersions.get(source) ?? 0) !== handledVersion &&
        passes < PageTranslationManager.MAX_REFRESH_PASSES
      )
      if (
        this.isPageTranslating &&
        this.translationSessionVersion === sessionVersion &&
        this.walkId === walkId &&
        source.isConnected &&
        (mutationVersions.get(source) ?? 0) !== handledVersion
      ) {
        // Still dirty after the pass cap — defer the follow-up.
        this.scheduleRetranslateRetry(source, sessionVersion)
      }
    } finally {
      refreshingSources.delete(source)
      if (mutationVersions.get(source) === handledVersion) {
        mutationVersions.delete(source)
      }
    }
  }

  private consumeRetranslationBudget(source: HTMLElement): boolean {
    return this.retranslationBudgetTracker.consume(source)
  }

  private scheduleRetranslateRetry(source: HTMLElement, sessionVersion: number): void {
    this.retranslationBudgetTracker.scheduleRetry(source, () => {
      void this.runScheduledRetranslate(source, sessionVersion)
    })
  }

  private async runScheduledRetranslate(
    source: HTMLElement,
    sessionVersion: number,
  ): Promise<void> {
    if (!this.isPageTranslating || this.translationSessionVersion !== sessionVersion) return
    // No pending mutation version means the source converged in the meantime.
    if (this.translatedSourceMutationVersions.get(source) === undefined) return
    const config = await getLocalConfig()
    if (!config) return
    if (!this.isPageTranslating || this.translationSessionVersion !== sessionVersion) return
    await this.retranslateChangedSource(source, config, sessionVersion)
  }

  private isWalkabilityAttributeMutation(record: MutationRecord): boolean {
    return (
      record.type === "attributes" &&
      (record.attributeName === "style" ||
        record.attributeName === "class" ||
        record.attributeName === "hidden" ||
        record.attributeName === "aria-hidden")
    )
  }

  /**
   * Recursively find and observe shadow roots and iframes in an element and its descendants
   * These can't be found as top level paragraph elements because isolated shadow roots and iframes are not
   * considered as part of the document.
   */
  private observeIsolatedDescendantsMutations(element: HTMLElement): void {
    // Check if this element has a shadow root
    if (element.shadowRoot) {
      for (const child of element.shadowRoot.children) {
        if (isHTMLElement(child)) {
          this.observeMutations(child)
        }
      }
    }

    // Recursively check children
    for (const child of element.children) {
      if (isHTMLElement(child)) {
        this.observeIsolatedDescendantsMutations(child)
      }
    }
  }
}
