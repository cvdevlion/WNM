import type { ThemePreset } from "@/types/config/theme"
import { IconCheck } from "@tabler/icons-react"
import { useTheme } from "@/components/providers/theme-provider"
import { themePresets } from "@/types/config/theme"
import { i18n } from "@/utils/i18n"

const PRESET_LABEL_KEY = {
  paper: "options.preference.appearanceAndLanguage.themePreset.paper.title",
  moon: "options.preference.appearanceAndLanguage.themePreset.moon.title",
  mono: "options.preference.appearanceAndLanguage.themePreset.mono.title",
  dawn: "options.preference.appearanceAndLanguage.themePreset.dawn.title",
} as const

const PRESET_DESCRIPTION_KEY = {
  paper: "options.preference.appearanceAndLanguage.themePreset.paper.description",
  moon: "options.preference.appearanceAndLanguage.themePreset.moon.description",
  mono: "options.preference.appearanceAndLanguage.themePreset.mono.description",
  dawn: "options.preference.appearanceAndLanguage.themePreset.dawn.description",
} as const

export function ThemePresetSelect() {
  const { themePreset, setThemePreset } = useTheme()

  return (
    <div className="theme-preset-grid" role="radiogroup">
      {themePresets.map((preset) => (
        <ThemePresetCard
          key={preset}
          preset={preset}
          selected={themePreset === preset}
          onSelect={() => setThemePreset(preset)}
        />
      ))}
    </div>
  )
}

function ThemePresetCard({
  preset,
  selected,
  onSelect,
}: {
  preset: ThemePreset
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      className="theme-preset-card"
      data-theme-preview={preset}
      data-selected={selected || undefined}
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
    >
      <span className="theme-preset-card__preview" aria-hidden="true">
        <span className="theme-preset-card__rail" />
        <span className="theme-preset-card__sheet">
          <span />
          <span />
          <span />
        </span>
      </span>
      <span className="theme-preset-card__copy">
        <strong>{i18n.t(PRESET_LABEL_KEY[preset])}</strong>
        <small>{i18n.t(PRESET_DESCRIPTION_KEY[preset])}</small>
      </span>
      {selected && <IconCheck className="theme-preset-card__check" aria-hidden="true" />}
    </button>
  )
}
