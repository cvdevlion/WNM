/**
 * Migration script from v092 to v093.
 *
 * Adds a user-controlled translation text colour and a visibility preference
 * for the in-page translation status control.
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
  const readingControl =
    translate.readingControl && typeof translate.readingControl === "object"
      ? translate.readingControl
      : {}

  return {
    ...oldConfig,
    translate: {
      ...translate,
      translationNodeStyle: {
        color: "#176e69",
        ...translationNodeStyle,
      },
      readingControl: {
        enabled: true,
        ...readingControl,
      },
    },
  }
}
