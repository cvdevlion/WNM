import { IconCheck } from "@tabler/icons-react"
import { useAtom } from "jotai"
import { DebouncedColorPicker } from "@/components/debounced-color-picker"
import { Button } from "@/components/ui/base-ui/button"
import { Switch } from "@/components/ui/base-ui/switch"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import { DEFAULT_TRANSLATION_TEXT_COLOR } from "@/utils/constants/translation-node-style"
import { i18n } from "@/utils/i18n"
import { ConfigItem } from "../../../components/config-item"
import { ConfigNavItem } from "../../../components/config-nav-item"
import { ConfigSection } from "../../../components/config-section"
import { FontFamilySelect } from "./font-family-select"
import { PresetStyleSelect } from "./preset-style-select"
import { StylePreview } from "./style-preview"

const TRANSLATION_COLOR_SWATCHES = [
  { color: "#000000", labelKey: "options.translation.translationStyle.colors.black" },
  { color: "#176e69", labelKey: "options.translation.translationStyle.colors.pine" },
  { color: "#345a78", labelKey: "options.translation.translationStyle.colors.indigo" },
  { color: "#b84c35", labelKey: "options.translation.translationStyle.colors.cinnabar" },
  { color: "#6b4f7d", labelKey: "options.translation.translationStyle.colors.purple" },
  { color: "#f5f1e8", labelKey: "options.translation.translationStyle.colors.moon" },
] as const

/** Controls how translated text is visually separated from the source page. */
export function TranslationStyleSection() {
  const [translateConfig, setTranslateConfig] = useAtom(configFieldsAtomMap.translate)
  const { translationNodeStyle } = translateConfig

  function setTranslationColor(color: string) {
    void setTranslateConfig({
      translationNodeStyle: { ...translationNodeStyle, color },
    })
  }

  return (
    <ConfigSection
      id="translation-style"
      title={i18n.t("options.translation.translationStyle.title")}
    >
      <ConfigItem
        orientation="vertical"
        title={i18n.t("options.translation.translationStyle.fontFamily")}
        description={i18n.t("options.translation.translationStyle.fontFamilyDescription")}
      >
        <FontFamilySelect />
      </ConfigItem>
      <ConfigItem
        orientation="vertical"
        title={i18n.t("options.translation.translationStyle.textColor")}
        description={i18n.t("options.translation.translationStyle.textColorDescription")}
      >
        <div className="translation-color-editor">
          <div className="translation-color-swatches" role="radiogroup">
            {TRANSLATION_COLOR_SWATCHES.map((swatch) => {
              const selected = translationNodeStyle.color.toLowerCase() === swatch.color
              return (
                <button
                  key={swatch.color}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={i18n.t(swatch.labelKey)}
                  title={i18n.t(swatch.labelKey)}
                  className="translation-color-swatch"
                  data-translation-color={swatch.color}
                  data-selected={selected || undefined}
                  style={{ "--swatch-color": swatch.color } as React.CSSProperties}
                  onClick={() => setTranslationColor(swatch.color)}
                >
                  {selected && <IconCheck aria-hidden="true" />}
                </button>
              )
            })}
          </div>
          <div className="translation-color-actions">
            <DebouncedColorPicker
              value={translationNodeStyle.color}
              onCommit={setTranslationColor}
              swatches={TRANSLATION_COLOR_SWATCHES.map((swatch) => swatch.color)}
              triggerLabel={i18n.t("options.translation.translationStyle.colorPicker")}
              triggerLabelPosition="right"
              triggerClassName="translation-color-trigger h-8"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={translationNodeStyle.color.toLowerCase() === DEFAULT_TRANSLATION_TEXT_COLOR}
              onClick={() => setTranslationColor(DEFAULT_TRANSLATION_TEXT_COLOR)}
            >
              {i18n.t("options.translation.translationStyle.resetColor")}
            </Button>
          </div>
        </div>
      </ConfigItem>
      <ConfigItem
        title={i18n.t("options.translation.translationStyle.readingControl")}
        description={i18n.t("options.translation.translationStyle.readingControlDescription")}
      >
        <Switch
          checked={translateConfig.readingControl.enabled}
          onCheckedChange={(enabled) => {
            void setTranslateConfig({
              readingControl: { ...translateConfig.readingControl, enabled },
            })
          }}
        />
      </ConfigItem>
      {!translationNodeStyle.isCustom && (
        <>
          <ConfigItem
            orientation="vertical"
            title={i18n.t("options.translation.translationStyle.presetStyle")}
            description={i18n.t("options.translation.translationStyle.description")}
          >
            <PresetStyleSelect />
          </ConfigItem>
          <StylePreview />
        </>
      )}
      <ConfigItem
        title={i18n.t("options.translation.translationStyle.useCustomStyle")}
        description={i18n.t("options.translation.translationStyle.useCustomStyleDescription")}
      >
        <Switch
          checked={translationNodeStyle.isCustom}
          onCheckedChange={(isCustom) => {
            void setTranslateConfig({ translationNodeStyle: { ...translationNodeStyle, isCustom } })
          }}
        />
      </ConfigItem>
      {translationNodeStyle.isCustom && (
        <ConfigNavItem
          to="/page-translation/custom-css"
          title={i18n.t("options.translation.translationStyle.cssEditor")}
          description={i18n.t("options.translation.translationStyle.cssEditorDescription")}
        />
      )}
    </ConfigSection>
  )
}
