import type { ReactNode } from "react"
import i18next, { changeLanguage } from "i18next"
import { useAtomValue } from "jotai"
import { Fragment, useEffect, useState } from "react"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import { setUiLanguage } from "./index"
import { resolveUiLocale } from "./locale-map"

/**
 * Applies the configured UI language to the React subtree and re-renders it on change.
 * When the target locale bundle is already loaded, language switching happens synchronously;
 * otherwise it fetches the locale JSON asset and remounts once loaded.
 */
export function LocaleBoundary({ children }: { children: ReactNode }) {
  const uiLanguage = useAtomValue(configFieldsAtomMap.uiLanguage)
  const resolvedLocale = resolveUiLocale(uiLanguage)
  const [renderedLocale, setRenderedLocale] = useState(resolvedLocale)

  if (
    i18next.language !== resolvedLocale &&
    i18next.hasResourceBundle(resolvedLocale, "translation")
  ) {
    void changeLanguage(resolvedLocale)
  }

  useEffect(() => {
    let cancelled = false
    if (i18next.language === resolvedLocale && i18next.hasResourceBundle(resolvedLocale, "translation")) {
      if (renderedLocale !== resolvedLocale) {
        setRenderedLocale(resolvedLocale)
      }
      return undefined
    }

    void setUiLanguage(uiLanguage).then(() => {
      if (!cancelled) {
        setRenderedLocale(resolvedLocale)
      }
    })

    return () => {
      cancelled = true
    }
  }, [renderedLocale, resolvedLocale, uiLanguage])

  const activeKey = i18next.hasResourceBundle(resolvedLocale, "translation")
    ? resolvedLocale
    : renderedLocale

  return <Fragment key={activeKey}>{children}</Fragment>
}
