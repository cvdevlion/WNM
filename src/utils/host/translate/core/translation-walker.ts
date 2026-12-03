import type { Config } from "@/types/config/config"
import type { WorkPacer } from "@/utils/scheduler"
import { createWorkPacer, pauseIfBudgetSpent } from "@/utils/scheduler"
import {
  BLOCK_ATTRIBUTE,
  CONTENT_WRAPPER_CLASS,
  PARAGRAPH_ATTRIBUTE,
  TRANSLATION_ONLY_ATTRIBUTE,
  WALKED_ATTRIBUTE,
} from "../../../constants/dom-labels"
import {
  isBlockTransNode,
  isHTMLElement,
  isNaturalBlockTransNode,
  isSiteRuleForceBlockStyleElement,
  isTextNode,
  isTransNode,
} from "../../dom/filter"
import { translateNodes } from "./translation-modes"
import { getTranslationOnlyAnchorState } from "./translation-state"

/**
 * Marker attributes can outlive their WeakMap state (extension reload on a
 * live tab). A ghost marker must not block walks forever — heal it and treat
 * the region as untranslated.
 */
function hasLiveTranslationOnlyAnchor(element: HTMLElement): boolean {
  const candidates: HTMLElement[] = element.hasAttribute(TRANSLATION_ONLY_ATTRIBUTE)
    ? [element]
    : []
  candidates.push(...element.querySelectorAll<HTMLElement>(`[${TRANSLATION_ONLY_ATTRIBUTE}]`))
  let live = false
  for (const candidate of candidates) {
    if (getTranslationOnlyAnchorState(candidate)) live = true
    else candidate.removeAttribute(TRANSLATION_ONLY_ATTRIBUTE)
  }
  return live
}

export async function translateWalkedElement(
  element: HTMLElement,
  walkId: string,
  config: Config,
  toggle: boolean = false,
  pacer: WorkPacer = createWorkPacer(),
  shouldContinue: () => boolean = () => true,
  isHoverTranslation: boolean = false,
): Promise<void> {
  await pauseIfBudgetSpent(pacer)
  if (!shouldContinue()) return

  if (
    !toggle &&
    (element.querySelector(`.${CONTENT_WRAPPER_CLASS}`) || hasLiveTranslationOnlyAnchor(element))
  ) {
    return
  }

  if (element.getAttribute(WALKED_ATTRIBUTE) !== walkId) return

  const promises: Promise<void>[] = []

  if (element.hasAttribute(PARAGRAPH_ATTRIBUTE)) {
    let hasBlockNodeChild = false
    let hasBlockLayoutChild = false

    for (const child of element.childNodes) {
      if (isHTMLElement(child)) {
        if (child.hasAttribute(BLOCK_ATTRIBUTE)) {
          hasBlockNodeChild = true
        }
        if (
          isNaturalBlockTransNode(child) ||
          (child.hasAttribute(BLOCK_ATTRIBUTE) && isSiteRuleForceBlockStyleElement(child, config))
        ) {
          hasBlockLayoutChild = true
        }
      }
    }

    const computedStyle = window.getComputedStyle(element)
    const isFlexParent = computedStyle.display.includes("flex")

    if (!hasBlockNodeChild) {
      promises.push(translateNodes([element], walkId, toggle, config, false, isHoverTranslation))
    } else {
      const children = [...element.childNodes]
      let consecutiveInlineNodes: ChildNode[] = []
      for (const child of children) {
        if (isTransNode(child) && isBlockTransNode(child) && !isTextNode(child)) {
          promises.push(
            translateNodes(
              consecutiveInlineNodes,
              walkId,
              toggle,
              config,
              !isFlexParent && hasBlockLayoutChild,
              isHoverTranslation,
            ),
          )
          consecutiveInlineNodes = []
          promises.push(
            translateWalkedElement(
              child,
              walkId,
              config,
              toggle,
              pacer,
              shouldContinue,
              isHoverTranslation,
            ),
          )
        } else {
          consecutiveInlineNodes.push(child)
        }
      }

      if (consecutiveInlineNodes.length) {
        promises.push(
          translateNodes(
            consecutiveInlineNodes,
            walkId,
            toggle,
            config,
            !isFlexParent && hasBlockLayoutChild,
            isHoverTranslation,
          ),
        )
      }
    }
  } else {
    for (const child of element.childNodes) {
      if (isHTMLElement(child)) {
        promises.push(
          translateWalkedElement(
            child,
            walkId,
            config,
            toggle,
            pacer,
            shouldContinue,
            isHoverTranslation,
          ),
        )
      }
    }
    if (element.shadowRoot) {
      for (const child of element.shadowRoot.children) {
        if (isHTMLElement(child)) {
          promises.push(
            translateWalkedElement(
              child,
              walkId,
              config,
              toggle,
              pacer,
              shouldContinue,
              isHoverTranslation,
            ),
          )
        }
      }
    }
  }
  await Promise.all(promises)
}
