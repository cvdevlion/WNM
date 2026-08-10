import type { TranslationNodeStylePreset } from "@/types/config/translate"
import { IconCheck } from "@tabler/icons-react"
import { useAtom } from "jotai"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import { TRANSLATION_NODE_STYLE } from "@/utils/constants/translation-node-style"
import { i18n } from "@/utils/i18n"

export function PresetStyleSelect() {
  const [translateConfig, setTranslateConfig] = useAtom(configFieldsAtomMap.translate)
  const { translationNodeStyle } = translateConfig

  function selectPreset(preset: TranslationNodeStylePreset) {
    void setTranslateConfig({ translationNodeStyle: { ...translationNodeStyle, preset } })
  }

  return (
    <div className="translation-style-grid" role="radiogroup">
      {TRANSLATION_NODE_STYLE.map((preset) => {
        const selected = translationNodeStyle.preset === preset
        return (
          <button
            key={preset}
            type="button"
            role="radio"
            aria-checked={selected}
            className="translation-style-card"
            data-style={preset}
            data-selected={selected || undefined}
            onClick={() => selectPreset(preset)}
          >
            <span className="translation-style-card__sample" aria-hidden="true">
              <span>译</span>
            </span>
            <span>{i18n.t(`options.translation.translationStyle.style.${preset}`)}</span>
            {selected && <IconCheck className="translation-style-card__check" aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}
