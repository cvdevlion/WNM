import type { ThemeMode, ThemePreset } from "@/types/config/theme"
import { storage } from "#imports"
import { DEFAULT_THEME_MODE, DEFAULT_THEME_PRESET } from "@/types/config/theme"
import { THEME_PRESET_STORAGE_KEY, THEME_STORAGE_KEY } from "./constants/config"

export function isDarkMode(themeMode: ThemeMode = "system"): boolean {
  if (themeMode === "system") {
    return (
      typeof window !== "undefined" &&
      (window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ?? false)
    )
  }
  return themeMode === "dark"
}

export function applyTheme(target: HTMLElement, theme: "light" | "dark") {
  target.classList.remove("light", "dark")
  target.classList.add(theme)
  target.style.colorScheme = theme
}

export function applyThemePreset(target: HTMLElement, preset: ThemePreset) {
  target.dataset.wangTheme = preset
}

export async function getLocalThemeMode(): Promise<ThemeMode> {
  const themeMode = await storage.getItem<ThemeMode>(`local:${THEME_STORAGE_KEY}`)
  return themeMode ?? DEFAULT_THEME_MODE
}

export async function getLocalThemePreset(): Promise<ThemePreset> {
  const themePreset = await storage.getItem<ThemePreset>(`local:${THEME_PRESET_STORAGE_KEY}`)
  return themePreset ?? DEFAULT_THEME_PRESET
}
