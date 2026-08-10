/**
 * Migration script from v093 to v094.
 *
 * Adds the Chinese translation font selector. Existing users keep the page's
 * own typeface until they explicitly select a typography preset.
 *
 * IMPORTANT: All values are hardcoded inline. Migration scripts are frozen
 * snapshots - never import constants or helpers that may change.
 */
export function migrate(oldConfig: any): any {
  if (!oldConfig || typeof oldConfig !== "object") return oldConfig

  const translate = oldConfig.translate
  if (!translate || typeof translate !== "object") return oldConfig

  const translationNodeStyle =
    translate.translationNodeStyle && typeof translate.translationNodeStyle === "object"
      ? translate.translationNodeStyle
      : {}
  const translationNodeStyleWithoutCustomFont = { ...translationNodeStyle }
  delete translationNodeStyleWithoutCustomFont.customFontFamily

  const fontFamily =
    translationNodeStyle.fontFamily === "custom"
      ? "inherit"
      : (translationNodeStyle.fontFamily ?? "inherit")

  return {
    ...oldConfig,
    translate: {
      ...translate,
      translationNodeStyle: {
        ...translationNodeStyleWithoutCustomFont,
        fontFamily,
      },
    },
  }
}
