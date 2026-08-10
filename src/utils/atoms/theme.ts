import type { ThemeMode, ThemePreset } from "@/types/config/theme"
import { atom } from "jotai"
import {
  DEFAULT_THEME_MODE,
  DEFAULT_THEME_PRESET,
  themeModeSchema,
  themePresetSchema,
} from "@/types/config/theme"
import { THEME_PRESET_STORAGE_KEY, THEME_STORAGE_KEY } from "../constants/config"
import { logger } from "../logger"
import { storageAdapter } from "./storage-adapter"

// Private base atom. Only export this for top-level hydration before ThemeProvider mounts.
export const baseThemeModeAtom = atom<ThemeMode>(DEFAULT_THEME_MODE)
export const baseThemePresetAtom = atom<ThemePreset>(DEFAULT_THEME_PRESET)

// Public atom with read/write - write always goes through storageAdapter
export const themeModeAtom = atom(
  (get) => get(baseThemeModeAtom),
  async (get, set, newValue: ThemeMode) => {
    const prev = get(baseThemeModeAtom)
    set(baseThemeModeAtom, newValue)
    try {
      await storageAdapter.set(THEME_STORAGE_KEY, newValue, themeModeSchema)
    } catch (error) {
      console.error("Failed to set themeMode to storage:", newValue, error)
      set(baseThemeModeAtom, prev)
    }
  },
)

export const themePresetAtom = atom(
  (get) => get(baseThemePresetAtom),
  async (get, set, newValue: ThemePreset) => {
    const prev = get(baseThemePresetAtom)
    set(baseThemePresetAtom, newValue)
    try {
      await storageAdapter.set(THEME_PRESET_STORAGE_KEY, newValue, themePresetSchema)
    } catch (error) {
      console.error("Failed to set themePreset to storage:", newValue, error)
      set(baseThemePresetAtom, prev)
    }
  },
)

baseThemeModeAtom.onMount = (setAtom: (newValue: ThemeMode) => void) => {
  void storageAdapter
    .get<ThemeMode>(THEME_STORAGE_KEY, DEFAULT_THEME_MODE, themeModeSchema)
    .then(setAtom)
  const unwatch = storageAdapter.watch<ThemeMode>(THEME_STORAGE_KEY, setAtom)

  const handleVisibilityChange = () => {
    if (document.visibilityState === "visible") {
      logger.info("baseThemeModeAtom onMount handleVisibilityChange when: ", new Date())
      void storageAdapter
        .get<ThemeMode>(THEME_STORAGE_KEY, DEFAULT_THEME_MODE, themeModeSchema)
        .then(setAtom)
    }
  }
  document.addEventListener("visibilitychange", handleVisibilityChange)

  return () => {
    unwatch()
    document.removeEventListener("visibilitychange", handleVisibilityChange)
  }
}

baseThemePresetAtom.onMount = (setAtom: (newValue: ThemePreset) => void) => {
  void storageAdapter
    .get<ThemePreset>(THEME_PRESET_STORAGE_KEY, DEFAULT_THEME_PRESET, themePresetSchema)
    .then(setAtom)
  return storageAdapter.watch<ThemePreset>(THEME_PRESET_STORAGE_KEY, setAtom)
}
