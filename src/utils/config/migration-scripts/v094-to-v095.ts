/**
 * Migration script from v094 to v095.
 *
 * Removes out-of-scope upstream Read Frog config branches (TTS, video subtitles,
 * floating button, side panel, beta experience, learning level, and custom
 * selection learning actions / Notebase / speak) from persisted user configs.
 *
 * IMPORTANT: All values are hardcoded inline. Migration scripts are frozen
 * snapshots - never import constants or helpers that may change.
 */
export function migrate(oldConfig: any): any {
  if (!oldConfig || typeof oldConfig !== "object") return oldConfig

  const nextConfig: Record<string, any> = { ...oldConfig }
  delete nextConfig.tts
  delete nextConfig.videoSubtitles
  delete nextConfig.floatingButton
  delete nextConfig.sideContent
  delete nextConfig.betaExperience

  if (nextConfig.language && typeof nextConfig.language === "object") {
    const nextLanguage = { ...nextConfig.language }
    delete nextLanguage.level
    nextConfig.language = nextLanguage
  }

  if (nextConfig.selectionToolbar && typeof nextConfig.selectionToolbar === "object") {
    const nextSelectionToolbar = { ...nextConfig.selectionToolbar }
    delete nextSelectionToolbar.builtInActions
    delete nextSelectionToolbar.customActions
    delete nextSelectionToolbar.saveSuggestion

    if (
      nextSelectionToolbar.features &&
      typeof nextSelectionToolbar.features === "object"
    ) {
      const nextFeatures = { ...nextSelectionToolbar.features }
      delete nextFeatures.speak
      nextSelectionToolbar.features = nextFeatures
    }

    nextConfig.selectionToolbar = nextSelectionToolbar
  }

  return nextConfig
}
