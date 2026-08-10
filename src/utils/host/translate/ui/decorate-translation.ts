import type { TranslationNodeStyleConfig } from "@/types/config/translate"
import { camelCase } from "case-anything"
import { translationNodeStylePresetSchema } from "@/types/config/translate"
import {
  CUSTOM_TRANSLATION_NODE_ATTRIBUTE,
  TRANSLATION_FONT_STACKS,
} from "@/utils/constants/translation-node-style"
import { getContainingShadowRoot } from "../../dom/node"
import { ensureCustomCSS, ensurePresetStyles } from "./style-injector"

const customTranslationNodeAttribute = camelCase(CUSTOM_TRANSLATION_NODE_ATTRIBUTE)
const TRANSLATION_COLOR_PROPERTY = "--read-frog-translation"
const TRANSLATION_FONT_PROPERTY = "--read-frog-translation-font-family"

function applyColorToTranslationNode(node: HTMLElement, color: string): void {
  node.style.setProperty(TRANSLATION_COLOR_PROPERTY, color)
}

function resolveTranslationFont(styleConfig: TranslationNodeStyleConfig): string {
  const fontFamily = styleConfig.fontFamily ?? "inherit"
  return TRANSLATION_FONT_STACKS[fontFamily] ?? TRANSLATION_FONT_STACKS.inherit
}

function applyFontToTranslationNode(
  node: HTMLElement,
  styleConfig: TranslationNodeStyleConfig,
): void {
  node.style.setProperty(TRANSLATION_FONT_PROPERTY, resolveTranslationFont(styleConfig))
}

/** Update translations already present on the page when the user changes colour. */
export function updateTranslationNodeColor(root: Document | ShadowRoot, color: string): void {
  const selector = `[data-${CUSTOM_TRANSLATION_NODE_ATTRIBUTE}]`
  root.querySelectorAll<HTMLElement>(selector).forEach((node) => {
    applyColorToTranslationNode(node, color)
  })

  root.querySelectorAll<HTMLElement>("*").forEach((element) => {
    if (element.shadowRoot) updateTranslationNodeColor(element.shadowRoot, color)
  })
}

/** Update Chinese translations already present on the page when typography changes. */
export function updateTranslationNodeFont(
  root: Document | ShadowRoot,
  styleConfig: TranslationNodeStyleConfig,
): void {
  const selector = `[data-${CUSTOM_TRANSLATION_NODE_ATTRIBUTE}]`
  root.querySelectorAll<HTMLElement>(selector).forEach((node) => {
    applyFontToTranslationNode(node, styleConfig)
  })

  root.querySelectorAll<HTMLElement>("*").forEach((element) => {
    if (element.shadowRoot) updateTranslationNodeFont(element.shadowRoot, styleConfig)
  })
}

export async function decorateTranslationNode(
  translatedNode: HTMLElement,
  styleConfig: TranslationNodeStyleConfig,
): Promise<void> {
  if (translationNodeStylePresetSchema.safeParse(styleConfig.preset).error) return

  applyColorToTranslationNode(translatedNode, styleConfig.color)
  applyFontToTranslationNode(translatedNode, styleConfig)

  const root = getContainingShadowRoot(translatedNode) ?? document

  if (styleConfig.isCustom && styleConfig.customCSS) {
    translatedNode.dataset[customTranslationNodeAttribute] = "custom"
    await ensureCustomCSS(root, styleConfig.customCSS)
    return
  }

  translatedNode.dataset[customTranslationNodeAttribute] = styleConfig.preset
  ensurePresetStyles(root)
}
