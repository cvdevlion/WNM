/**
 * Migration script from v091 to v092.
 *
 * Input translation originally defaulted to the reverse of the common writing
 * workflow: translation target language -> webpage source language. Only that
 * exact legacy default is reversed here. Explicit language choices, cyclic
 * translation, and every other input-translation setting are preserved.
 *
 * IMPORTANT: All values are hardcoded inline. Migration scripts are frozen
 * snapshots - never import constants or helpers that may change.
 */
export function migrate(oldConfig: any): any {
  if (!oldConfig || typeof oldConfig !== "object") return oldConfig

  const inputTranslation = oldConfig.inputTranslation
  if (
    !inputTranslation ||
    typeof inputTranslation !== "object" ||
    inputTranslation.fromLang !== "targetCode" ||
    inputTranslation.toLang !== "sourceCode" ||
    inputTranslation.enableCycle !== false
  ) {
    return oldConfig
  }

  return {
    ...oldConfig,
    inputTranslation: {
      ...inputTranslation,
      fromLang: "sourceCode",
      toLang: "targetCode",
      timeThreshold: inputTranslation.timeThreshold === 300 ? 500 : inputTranslation.timeThreshold,
    },
  }
}
