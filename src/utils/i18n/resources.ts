import { browser } from "#imports"
import { logger } from "@/utils/logger"

/**
 * The interface languages the runtime i18next engine can switch between.
 *
 * MUST stay in sync with the `uiLanguage` enum in `@/types/config/config` and the
 * files under `src/locales/`.
 */
export const SUPPORTED_UI_LOCALES = [
  "en",
  "es",
  "ja",
  "ko",
  "ru",
  "tr",
  "vi",
  "zh-CN",
  "zh-TW",
] as const

export type SupportedUiLocale = (typeof SUPPORTED_UI_LOCALES)[number]

export const DEFAULT_UI_LOCALE: SupportedUiLocale = "en"

export interface LocaleTree {
  [key: string]: string | LocaleTree
}

const loadedLocales = new Map<SupportedUiLocale, LocaleTree>()
const pendingLoads = new Map<SupportedUiLocale, Promise<LocaleTree>>()

/**
 * Fetch a pre-converted locale JSON emitted into `locales/<lng>.json` at build
 * time. Loading only the active locale avoids duplicating all 9 YAML files into
 * every content script and UI bundle.
 */
export async function loadLocaleResource(locale: SupportedUiLocale): Promise<LocaleTree> {
  const cached = loadedLocales.get(locale)
  if (cached) return cached

  const inFlight = pendingLoads.get(locale)
  if (inFlight) return inFlight

  const loadPromise = (async (): Promise<LocaleTree> => {
    try {
      const runtime = browser?.runtime as { getURL?: (path: string) => string } | undefined
      if (typeof runtime?.getURL !== "function") {
        return {}
      }

      const url = runtime.getURL(`locales/${locale}.json`)
      const response = await fetch(url)
      if (!response.ok) {
        logger.warn(`[i18n] Failed to fetch locale "${locale}": HTTP ${response.status}`)
        return {}
      }

      const data = (await response.json()) as LocaleTree
      loadedLocales.set(locale, data)
      return data
    } catch (error) {
      logger.warn(`[i18n] Failed to load locale "${locale}"`, error)
      return {}
    } finally {
      pendingLoads.delete(locale)
    }
  })()

  pendingLoads.set(locale, loadPromise)
  return loadPromise
}
