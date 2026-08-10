import "@/utils/zod-config"
import type { Config } from "@/types/config/config"
import type { ThemeMode, ThemePreset } from "@/types/config/theme"
import { QueryClientProvider } from "@tanstack/react-query"
import { Provider as JotaiProvider } from "jotai"
import { useHydrateAtoms } from "jotai/utils"
import * as React from "react"
import { HashRouter } from "react-router"
import { ThemeProvider } from "@/components/providers/theme-provider"
import { RecoveryBoundary } from "@/components/recovery/recovery-boundary"
import { SidebarProvider } from "@/components/ui/base-ui/sidebar"
import { AnchoredToastProvider, ToastProvider } from "@/components/ui/base-ui/toast"
import { TooltipProvider } from "@/components/ui/base-ui/tooltip"
import { configAtom } from "@/utils/atoms/config"
import { baseThemeModeAtom, baseThemePresetAtom } from "@/utils/atoms/theme"
import { getLocalConfig } from "@/utils/config/storage"
import { DEFAULT_CONFIG } from "@/utils/constants/config"
import { initI18n } from "@/utils/i18n"
import { LocaleBoundary } from "@/utils/i18n/locale-boundary"
import { renderPersistentReactRoot } from "@/utils/react-root"
import { queryClient } from "@/utils/tanstack-query"
import {
  applyTheme,
  applyThemePreset,
  getLocalThemeMode,
  getLocalThemePreset,
  isDarkMode,
} from "@/utils/theme"
import App from "./app"
import { AppSidebar } from "./app-sidebar"
import { SettingsSearch } from "./command-palette/settings-search"
import { ScrollRestoration } from "./navigation/scroll-restoration"
import "@/assets/styles/theme.css"
import "@/assets/styles/wang-brand.css"
import "./style.css"

function HydrateAtoms({
  initialValues,
  children,
}: {
  initialValues: [
    [typeof configAtom, Config],
    [typeof baseThemeModeAtom, ThemeMode],
    [typeof baseThemePresetAtom, ThemePreset],
  ]
  children: React.ReactNode
}) {
  useHydrateAtoms(initialValues)
  return children
}

async function initApp() {
  const root = document.getElementById("root")!
  root.className = "options-root antialiased bg-background"

  const [configValue, themeMode, themePreset] = await Promise.all([
    getLocalConfig(),
    getLocalThemeMode(),
    getLocalThemePreset(),
  ])
  const config = configValue ?? DEFAULT_CONFIG

  await initI18n(config.uiLanguage)

  applyTheme(document.documentElement, isDarkMode(themeMode) ? "dark" : "light")
  applyThemePreset(document.documentElement, themePreset)

  renderPersistentReactRoot(
    root,
    <React.StrictMode>
      <JotaiProvider>
        <HydrateAtoms
          initialValues={[
            [configAtom, config],
            [baseThemeModeAtom, themeMode],
            [baseThemePresetAtom, themePreset],
          ]}
        >
          <QueryClientProvider client={queryClient}>
            <HashRouter>
              <SidebarProvider>
                <ThemeProvider>
                  <TooltipProvider>
                    <LocaleBoundary>
                      <ToastProvider>
                        <AnchoredToastProvider>
                          <RecoveryBoundary>
                            <ScrollRestoration />
                            <AppSidebar />
                            <App />
                            <SettingsSearch />
                          </RecoveryBoundary>
                        </AnchoredToastProvider>
                      </ToastProvider>
                    </LocaleBoundary>
                  </TooltipProvider>
                </ThemeProvider>
              </SidebarProvider>
            </HashRouter>
          </QueryClientProvider>
        </HydrateAtoms>
      </JotaiProvider>
    </React.StrictMode>,
  )
}

void initApp()
