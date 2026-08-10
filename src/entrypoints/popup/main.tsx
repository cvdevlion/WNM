import "@/utils/zod-config"
import type { Config } from "@/types/config/config"
import type { ThemeMode, ThemePreset } from "@/types/config/theme"
import type { TranslationState } from "@/types/translation-state"
import { QueryClientProvider } from "@tanstack/react-query"
import { Provider as JotaiProvider } from "jotai"
import { useHydrateAtoms } from "jotai/utils"
import * as React from "react"
import { browser } from "#imports"
import { ThemeProvider } from "@/components/providers/theme-provider"
import { RecoveryBoundary } from "@/components/recovery/recovery-boundary"
import { ToastProvider } from "@/components/ui/base-ui/toast"
import { TooltipProvider } from "@/components/ui/base-ui/tooltip"
import { configAtom } from "@/utils/atoms/config"
import { baseThemeModeAtom, baseThemePresetAtom } from "@/utils/atoms/theme"
import { getLocalConfig } from "@/utils/config/storage"
import { DEFAULT_CONFIG } from "@/utils/constants/config"
import { initI18n } from "@/utils/i18n"
import { LocaleBoundary } from "@/utils/i18n/locale-boundary"
import { sendMessage } from "@/utils/message"
import { renderPersistentReactRoot } from "@/utils/react-root"
import { queryClient } from "@/utils/tanstack-query"
import { getLocalThemeMode, getLocalThemePreset } from "@/utils/theme"
import App from "./app"
import {
  activeTabIdAtom,
  activeTranslationStateAtom,
  getIsInPatterns,
  isCurrentSiteInPatternsAtom,
  isPageTranslatedAtom,
} from "./atoms/auto-translate"
import { isIgnoreTabAtom, isIgnoreUrl } from "./atoms/ignore"
import {
  isCurrentSiteInBlacklistAtom,
  isCurrentSiteInWhitelistAtom,
  isInSiteControlList,
} from "./atoms/site-control"
import "@fontsource-variable/inter/index.css"
import "@/assets/styles/text-small.css"
import "@/assets/styles/theme.css"
import "@/assets/styles/wang-brand.css"
import "./popup.css"

function HydrateAtoms({
  initialValues,
  children,
}: {
  initialValues: [
    [typeof configAtom, Config],
    [typeof isPageTranslatedAtom, boolean],
    [typeof isCurrentSiteInPatternsAtom, boolean],
    [typeof isIgnoreTabAtom, boolean],
    [typeof isCurrentSiteInWhitelistAtom, boolean],
    [typeof isCurrentSiteInBlacklistAtom, boolean],
    [typeof baseThemeModeAtom, ThemeMode],
    [typeof baseThemePresetAtom, ThemePreset],
    [typeof activeTabIdAtom, number | null],
    [typeof activeTranslationStateAtom, TranslationState],
  ]
  children: React.ReactNode
}) {
  useHydrateAtoms(initialValues)
  return children
}

async function initApp() {
  const root = document.getElementById("root")!
  root.className = "text-base antialiased w-[392px] bg-background"

  const [configValue, themeMode, themePreset, currentWindowTabs] = await Promise.all([
    getLocalConfig(),
    getLocalThemeMode(),
    getLocalThemePreset(),
    browser.tabs.query({ currentWindow: true }),
  ])
  const config = configValue ?? DEFAULT_CONFIG

  const browserActiveTab = currentWindowTabs.find((tab) => tab.active)
  const activeTab =
    browserActiveTab && !isIgnoreUrl(browserActiveTab.url ?? "")
      ? browserActiveTab
      : currentWindowTabs
          .filter((tab) => !isIgnoreUrl(tab.url ?? ""))
          .toSorted((left, right) => (right.lastAccessed ?? 0) - (left.lastAccessed ?? 0))[0]

  await initI18n(config.uiLanguage)

  const tabId = activeTab?.id

  let translationState: TranslationState = { enabled: false, status: "idle" }
  if (tabId) {
    translationState =
      (await sendMessage("getPageTranslationStateByTabId", { tabId })) ?? translationState
  }
  const isPageTranslated = translationState.enabled

  const isInPatterns = tabId ? await getIsInPatterns(config.translate) : false

  const activeTabUrl = activeTab?.url || ""
  const isIgnoreTab = isIgnoreUrl(activeTabUrl)
  const isInWhitelist = activeTabUrl
    ? isInSiteControlList(config.siteControl.whitelistPatterns, activeTabUrl)
    : false
  const isInBlacklist = activeTabUrl
    ? isInSiteControlList(config.siteControl.blacklistPatterns, activeTabUrl)
    : false

  renderPersistentReactRoot(
    root,
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <JotaiProvider>
          <HydrateAtoms
            initialValues={[
              [configAtom, config],
              [isPageTranslatedAtom, isPageTranslated],
              [isCurrentSiteInPatternsAtom, isInPatterns],
              [isIgnoreTabAtom, isIgnoreTab],
              [isCurrentSiteInWhitelistAtom, isInWhitelist],
              [isCurrentSiteInBlacklistAtom, isInBlacklist],
              [baseThemeModeAtom, themeMode],
              [baseThemePresetAtom, themePreset],
              [activeTabIdAtom, tabId ?? null],
              [activeTranslationStateAtom, translationState],
            ]}
          >
            <ThemeProvider>
              <TooltipProvider>
                <LocaleBoundary>
                  <ToastProvider>
                    <RecoveryBoundary>
                      <App />
                    </RecoveryBoundary>
                  </ToastProvider>
                </LocaleBoundary>
              </TooltipProvider>
            </ThemeProvider>
          </HydrateAtoms>
        </JotaiProvider>
      </QueryClientProvider>
    </React.StrictMode>,
  )
}

void initApp()
