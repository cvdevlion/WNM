import type { PageTranslationManager } from "./page-translation"
import type { Config } from "@/types/config/config"
import {
  updateTranslationNodeColor,
  updateTranslationNodeFont,
} from "@/utils/host/translate/ui/decorate-translation"

/**
 * Handles config changes and re-translates page when translation mode changes
 * while page translation is active.
 */
export function handleTranslationModeChange(
  newConfig: Config | null,
  oldConfig: Config | null,
  manager: PageTranslationManager,
): void {
  const modeChanged =
    newConfig && oldConfig && newConfig.translate.mode !== oldConfig.translate.mode
  const newTranslationColor = newConfig?.translate.translationNodeStyle?.color
  const oldTranslationColor = oldConfig?.translate.translationNodeStyle?.color
  const colorChanged =
    newTranslationColor !== undefined && newTranslationColor !== oldTranslationColor

  if (colorChanged) {
    updateTranslationNodeColor(document, newTranslationColor)
  }

  const newStyle = newConfig?.translate.translationNodeStyle
  const oldStyle = oldConfig?.translate.translationNodeStyle
  const fontChanged =
    newStyle !== undefined && newStyle.fontFamily !== oldStyle?.fontFamily

  if (fontChanged) {
    updateTranslationNodeFont(document, newStyle)
  }

  if (modeChanged && manager.isActive) {
    void manager.restartForModeChange()
  }
}
