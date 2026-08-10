import "@/utils/zod-config"
import type { ContentScriptContext } from "#imports"
import type { Config } from "@/types/config/config"
import type { ThemeMode } from "@/types/config/theme"
import { QueryClientProvider } from "@tanstack/react-query"
import { Provider as JotaiProvider } from "jotai"
import { useHydrateAtoms } from "jotai/utils"
import ReactDOM from "react-dom/client"
import { createShadowRootUi, defineContentScript } from "#imports"
import { ThemeProvider } from "@/components/providers/theme-provider"
import { TooltipProvider } from "@/components/ui/base-ui/tooltip"
import { configAtom } from "@/utils/atoms/config"
import { baseThemeModeAtom } from "@/utils/atoms/theme"
import { DEFAULT_CONFIG } from "@/utils/constants/config"
import { getLocalConfig } from "@/utils/config/storage"
import { initI18n } from "@/utils/i18n"
import { LocaleBoundary } from "@/utils/i18n/locale-boundary"
import { ensureIconifyBackgroundFetch } from "@/utils/iconify/setup-background-fetch"
import { protectSelectAllShadowRoot } from "@/utils/select-all"
import { insertShadowRootUIWrapperInto, OVERLAY_SHADOW_ROOT_CSS } from "@/utils/shadow-root"
import {
  clearEffectiveSiteControlUrl,
  getEffectiveSiteControlUrl,
  isSiteEnabled,
} from "@/utils/site-control"
import { queryClient } from "@/utils/tanstack-query"
import { getLocalThemeMode } from "@/utils/theme"
import App from "./app"
import { setupExternalSelectionSource } from "./external-selection-source"
import "@/assets/styles/theme.css"
import "@/assets/styles/wang-brand.css"
import "./selection.css"

function HydrateAtoms({
  config,
  themeMode,
  children,
}: {
  config: Config
  themeMode: ThemeMode
  children: React.ReactNode
}) {
  useHydrateAtoms([
    [baseThemeModeAtom, themeMode],
    [configAtom, config],
  ])
  return children
}

// eslint-disable-next-line import/no-mutable-exports
export let shadowWrapper: HTMLElement | null = null

declare global {
  interface Window {
    __READ_FROG_SELECTION_INJECTED__?: boolean
  }
}

async function mountSelectionUI(ctx: ContentScriptContext, config: Config) {
  ensureIconifyBackgroundFetch()

  const themeMode = await getLocalThemeMode()

  const ui = await createShadowRootUi(ctx, {
    // Keep the internal element name ASCII-only and independent from branding.
    // WXT uses this value as part of the shadow host/custom-element identity.
    name: "wang-zhong-wang-selection",
    position: "overlay",
    anchor: "body",
    css: OVERLAY_SHADOW_ROOT_CSS,
    onMount: (container, shadow, shadowHost) => {
      const wrapper = insertShadowRootUIWrapperInto(container, shadowHost)
      shadowWrapper = wrapper
      protectSelectAllShadowRoot(shadowHost, wrapper)

      const root = ReactDOM.createRoot(wrapper)
      root.render(
        <QueryClientProvider client={queryClient}>
          <JotaiProvider>
            <HydrateAtoms config={config} themeMode={themeMode}>
              <ThemeProvider container={wrapper}>
                <TooltipProvider>
                  <LocaleBoundary>
                    <App uiContainer={container} portalContainer={shadow} />
                  </LocaleBoundary>
                </TooltipProvider>
              </ThemeProvider>
            </HydrateAtoms>
          </JotaiProvider>
        </QueryClientProvider>,
      )
      return root
    },
    onRemove: (root) => {
      root?.unmount()
      shadowWrapper = null
    },
  })

  ui.mount()
}

export default defineContentScript({
  matches: ["*://*/*", "file:///*"],
  cssInjectionMode: "ui",
  async main(ctx) {
    // Prevent double injection (manifest-based + programmatic injection)
    if (window.__READ_FROG_SELECTION_INJECTED__) return
    window.__READ_FROG_SELECTION_INJECTED__ = true

    ctx.onInvalidated(() => {
      window.__READ_FROG_SELECTION_INJECTED__ = false
      clearEffectiveSiteControlUrl()
    })

    // Check global site control
    const config = await getLocalConfig()
    const siteControlUrl = getEffectiveSiteControlUrl(window.location.href)
    if (!isSiteEnabled(siteControlUrl, config)) {
      window.__READ_FROG_SELECTION_INJECTED__ = false
      clearEffectiveSiteControlUrl()
      return
    }

    // Answer ebook bridge handshakes before the React UI finishes mounting
    const cleanupExternalSelectionSource = setupExternalSelectionSource()
    if (cleanupExternalSelectionSource) {
      ctx.onInvalidated(cleanupExternalSelectionSource)
    }

    await initI18n(config?.uiLanguage)

    void mountSelectionUI(ctx, config ?? DEFAULT_CONFIG)
  },
})
