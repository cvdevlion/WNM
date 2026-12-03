import type { ThemeMode, ThemePreset } from "@/types/config/theme"
import ReactDOM from "react-dom/client"
import { storage } from "#imports"
import { DEFAULT_THEME_MODE, DEFAULT_THEME_PRESET } from "@/types/config/theme"
import { THEME_PRESET_STORAGE_KEY, THEME_STORAGE_KEY } from "@/utils/constants/config"
import { NOTRANSLATE_CLASS, REACT_SHADOW_HOST_CLASS } from "@/utils/constants/dom-labels"
import { ShadowHostBuilder } from "@/utils/react-shadow-host/shadow-host-builder"
import { applyTheme, applyThemePreset, getLocalThemeMode, getLocalThemePreset } from "@/utils/theme"
import { ReadingControl } from "./reading-control"
import controlCSS from "./reading-control.css?inline"

function bindReadingControlTheme(host: HTMLElement): () => void {
  let active = true
  let themeMode: ThemeMode = DEFAULT_THEME_MODE
  let themePreset: ThemePreset = DEFAULT_THEME_PRESET
  const systemTheme = window.matchMedia?.("(prefers-color-scheme: dark)")
  const apply = () => {
    applyTheme(host, themeMode === "system" ? (systemTheme?.matches ? "dark" : "light") : themeMode)
    applyThemePreset(host, themePreset)
  }

  apply()
  void Promise.all([getLocalThemeMode(), getLocalThemePreset()]).then(([mode, preset]) => {
    if (!active) return
    themeMode = mode
    themePreset = preset
    apply()
  })

  const unwatchThemeMode = storage.watch<ThemeMode>(`local:${THEME_STORAGE_KEY}`, (value) => {
    themeMode = value ?? DEFAULT_THEME_MODE
    apply()
  })
  const unwatchThemePreset = storage.watch<ThemePreset>(
    `local:${THEME_PRESET_STORAGE_KEY}`,
    (value) => {
      themePreset = value ?? DEFAULT_THEME_PRESET
      apply()
    },
  )
  const handleSystemThemeChange = () => {
    if (themeMode === "system") apply()
  }
  systemTheme?.addEventListener("change", handleSystemThemeChange)

  return () => {
    active = false
    unwatchThemeMode()
    unwatchThemePreset()
    systemTheme?.removeEventListener("change", handleSystemThemeChange)
  }
}

interface ReactShadowHostElement extends HTMLDivElement {
  __reactShadowContainerCleanup?: () => void
  __reactShadowContainerCleaned?: boolean
}

export function mountReadingControl(actions: {
  onShowOriginal: () => void
  onResumeTranslation: () => Promise<void>
  onRetryFailed: () => Promise<number>
}): () => void {
  const host = document.createElement("div") as ReactShadowHostElement
  host.classList.add(REACT_SHADOW_HOST_CLASS, NOTRANSLATE_CLASS)
  host.setAttribute("data-wang-reading-control", "")
  const shadowRoot = host.attachShadow({ mode: "open" })
  const hostBuilder = new ShadowHostBuilder(shadowRoot, {
    position: "block",
    inheritStyles: false,
    cssContent: [controlCSS],
    style: {
      position: "fixed",
      inset: "0",
      zIndex: "2147483646",
      pointerEvents: "none",
    },
  })
  const unbindTheme = bindReadingControlTheme(host)
  const container = hostBuilder.build()
  const root = ReactDOM.createRoot(container)
  root.render(<ReadingControl {...actions} />)
  host.__reactShadowContainerCleanup = () => {
    unbindTheme()
    root.unmount()
    hostBuilder.cleanup()
  }
  ;(document.body ?? document.documentElement).appendChild(host)

  return () => {
    if (!host.__reactShadowContainerCleaned) {
      host.__reactShadowContainerCleanup?.()
      host.__reactShadowContainerCleaned = true
    }
    host.remove()
  }
}
