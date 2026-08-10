import { IconCheck } from "@tabler/icons-react"
import { useAtom } from "jotai"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import { TRANSLATION_FONT_FAMILIES } from "@/utils/constants/translation-node-style"
import { i18n } from "@/utils/i18n"

const FONT_LABEL_KEY = {
  inherit: "options.translation.translationStyle.fonts.inherit.title",
  sans: "options.translation.translationStyle.fonts.sans.title",
  serif: "options.translation.translationStyle.fonts.serif.title",
  kai: "options.translation.translationStyle.fonts.kai.title",
  fangsong: "options.translation.translationStyle.fonts.fangsong.title",
  lisu: "options.translation.translationStyle.fonts.lisu.title",
} as const

const FONT_SAMPLE = {
  inherit: "原",
  sans: "译",
  serif: "宋",
  kai: "楷",
  fangsong: "仿",
  lisu: "隶",
} as const

export function FontFamilySelect() {
  const [translateConfig, setTranslateConfig] = useAtom(configFieldsAtomMap.translate)
  const { translationNodeStyle } = translateConfig

  function updateFont(fontFamily: typeof translationNodeStyle.fontFamily) {
    void setTranslateConfig({
      translationNodeStyle: { ...translationNodeStyle, fontFamily },
    })
  }

  return (
    <div className="translation-font-picker">
      <div className="translation-font-grid" role="radiogroup">
        {TRANSLATION_FONT_FAMILIES.map((fontFamily) => {
          const selected = translationNodeStyle.fontFamily === fontFamily
          return (
            <button
              key={fontFamily}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={i18n.t(FONT_LABEL_KEY[fontFamily])}
              className="translation-font-card"
              data-font-family={fontFamily}
              data-selected={selected || undefined}
              onClick={() => updateFont(fontFamily)}
            >
              <span className="translation-font-card__sample" aria-hidden="true">
                {FONT_SAMPLE[fontFamily]}
              </span>
              <span className="translation-font-card__copy">
                <strong>{i18n.t(FONT_LABEL_KEY[fontFamily])}</strong>
              </span>
              {selected && (
                <IconCheck className="translation-font-card__check" aria-hidden="true" />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
