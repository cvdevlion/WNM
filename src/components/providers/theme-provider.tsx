import type { Theme, ThemeMode, ThemePreset } from "@/types/config/theme"
import { useAtom } from "jotai"
import { createContext, use, useLayoutEffect, useMemo, useSyncExternalStore } from "react"
import { themeModeAtom, themePresetAtom } from "@/utils/atoms/theme"
import { applyTheme, applyThemePreset } from "@/utils/theme"

interface ThemeContextI {
  theme: Theme
  themeMode: ThemeMode
  themePreset: ThemePreset
  setThemeMode: (mode: ThemeMode) => void
  setThemePreset: (preset: ThemePreset) => void
}

export const ThemeContext = createContext<ThemeContextI | undefined>(undefined)

export function ThemeProvider({
  children,
  container,
  forcedTheme,
}: {
  children: React.ReactNode
  container?: HTMLElement
  forcedTheme?: Theme
}) {
  const [themeMode, setThemeMode] = useAtom(themeModeAtom)
  const [themePreset, setThemePreset] = useAtom(themePresetAtom)

  const prefersDark = useSyncExternalStore(
    (cb) => {
      const mq = window?.matchMedia?.("(prefers-color-scheme: dark)")
      if (!mq) {
        return () => {}
      }

      mq.addEventListener("change", cb)
      return () => mq.removeEventListener("change", cb)
    },
    () => window?.matchMedia?.("(prefers-color-scheme: dark)")?.matches ?? false,
  )

  const theme: Theme =
    forcedTheme ?? (themeMode === "system" ? (prefersDark ? "dark" : "light") : themeMode)

  // Apply theme to document or shadow root container
  useLayoutEffect(() => {
    const target = container ?? document.documentElement
    applyTheme(target, theme)
    applyThemePreset(target, themePreset)
  }, [theme, themePreset, container])

  const contextValue = useMemo(
    () => ({ theme, themeMode, themePreset, setThemeMode, setThemePreset }),
    [theme, themeMode, themePreset, setThemeMode, setThemePreset],
  )

  return <ThemeContext value={contextValue}>{children}</ThemeContext>
}

export function useTheme(): ThemeContextI {
  const context = use(ThemeContext)
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider")
  }
  return context
}
