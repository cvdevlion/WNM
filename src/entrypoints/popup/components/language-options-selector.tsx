import type { LangCodeISO6393 } from "@/types/languages"
import type { LanguageItem } from "@/components/language-combobox-options"
import { Combobox as ComboboxPrimitive } from "@base-ui/react"
import { IconChevronDown } from "@tabler/icons-react"
import { useAtom, useAtomValue } from "jotai"
import { useMemo, useState } from "react"
import { filterLanguage } from "@/components/language-combobox-options"
import { Button } from "@/components/ui/base-ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/base-ui/combobox"
import { Icon } from "@/components/ui/icon"
import { langCodeISO6393Schema } from "@/types/languages"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import { detectedCodeAtom } from "@/utils/atoms/detected-code"
import { i18n } from "@/utils/i18n"
import { getLanguageLabel, getLanguageName } from "@/utils/language-labels"

function createLanguageItem(code: LangCodeISO6393): LanguageItem<LangCodeISO6393> {
  return {
    value: code,
    label: getLanguageLabel(code),
    name: getLanguageName(code),
  }
}

const langSelectorTriggerClasses =
  "language-trigger !h-16 min-w-0 flex-1 rounded-xl border-0 shadow-none pr-3 gap-1 justify-between bg-transparent"

const langSelectorContentClasses = "flex flex-col items-start text-base font-medium min-w-0 flex-1"

function LanguageComboboxTrigger({
  label,
  subtitle,
  ariaLabel,
}: {
  label: string
  subtitle: string
  ariaLabel: string
}) {
  return (
    <ComboboxPrimitive.Trigger
      render={
        <Button
          type="button"
          variant="outline"
          className={langSelectorTriggerClasses}
          aria-label={ariaLabel}
          title={label}
        />
      }
    >
      <div className={langSelectorContentClasses}>
        <span className="w-full truncate text-left">{label}</span>
        <span className="text-sm text-neutral-500">{subtitle}</span>
      </div>
      <IconChevronDown className="size-4 text-muted-foreground" />
    </ComboboxPrimitive.Trigger>
  )
}

export default function LanguageOptionsSelector() {
  const [language, setLanguage] = useAtom(configFieldsAtomMap.language)
  const detectedCode = useAtomValue(detectedCodeAtom)
  const [swapFlip, setSwapFlip] = useState(false)

  const targetLanguageItems = useMemo(
    () => langCodeISO6393Schema.options.map(createLanguageItem),
    [],
  )
  const sourceLanguageItems = useMemo<LanguageItem[]>(
    () => [
      {
        value: "auto",
        label: getLanguageLabel(detectedCode),
        name: getLanguageName(detectedCode),
      },
      ...targetLanguageItems,
    ],
    [detectedCode, targetLanguageItems],
  )
  const currentSourceItem = useMemo(
    () =>
      sourceLanguageItems.find((item) => item.value === language.sourceCode) ??
      sourceLanguageItems[0] ??
      null,
    [language.sourceCode, sourceLanguageItems],
  )
  const currentTargetItem = useMemo(
    () => targetLanguageItems.find((item) => item.value === language.targetCode) ?? null,
    [language.targetCode, targetLanguageItems],
  )

  const handleSourceLangChange = (item: LanguageItem | null) => {
    if (!item || item.value === language.sourceCode) return
    void setLanguage({ sourceCode: item.value })
  }

  const handleTargetLangChange = (item: LanguageItem | null) => {
    if (!item || item.value === "auto" || item.value === language.targetCode) return
    void setLanguage({ targetCode: item.value })
  }

  const effectiveSourceCode: LangCodeISO6393 =
    language.sourceCode === "auto" ? detectedCode : language.sourceCode
  const canSwapLanguages = effectiveSourceCode !== language.targetCode

  const handleSwapLanguages = () => {
    if (!canSwapLanguages) return
    setSwapFlip((prev) => !prev)
    void setLanguage({
      sourceCode: language.targetCode,
      targetCode: effectiveSourceCode,
    })
  }

  const sourceLangLabel =
    language.sourceCode === "auto"
      ? (currentSourceItem?.name ?? getLanguageName(detectedCode))
      : (currentSourceItem?.name ?? getLanguageName(language.sourceCode))

  const targetLangLabel = currentTargetItem?.name ?? getLanguageName(language.targetCode)

  return (
    <section className="language-card" aria-label={i18n.t("popup.languageDirection")}>
      <Combobox
        value={currentSourceItem}
        onValueChange={handleSourceLangChange}
        items={sourceLanguageItems}
        filter={filterLanguage}
        autoHighlight
      >
        <LanguageComboboxTrigger
          label={sourceLangLabel}
          subtitle={
            language.sourceCode === "auto" ? i18n.t("popup.autoLang") : i18n.t("popup.sourceLang")
          }
          ariaLabel={i18n.t("popup.sourceLang")}
        />
        <ComboboxContent className="w-72 rounded-lg shadow-md">
          <ComboboxInput
            showTrigger={false}
            placeholder={i18n.t("translationHub.searchLanguages")}
          />
          <ComboboxList>
            {(item: LanguageItem) => (
              <ComboboxItem key={item.value} value={item}>
                {item.label}
                {item.value === "auto" && <AutoLangCell />}
              </ComboboxItem>
            )}
          </ComboboxList>
          <ComboboxEmpty>{i18n.t("translationHub.noLanguagesFound")}</ComboboxEmpty>
        </ComboboxContent>
      </Combobox>
      <button
        type="button"
        className="language-arrow"
        data-flipped={swapFlip || undefined}
        disabled={!canSwapLanguages}
        aria-label={i18n.t("popup.languageDirection")}
        title={i18n.t("popup.languageDirection")}
        onClick={handleSwapLanguages}
      >
        <Icon icon="tabler:arrows-exchange" className="language-arrow-icon size-4" />
      </button>
      <Combobox
        value={currentTargetItem}
        onValueChange={handleTargetLangChange}
        items={targetLanguageItems}
        filter={filterLanguage}
        autoHighlight
      >
        <LanguageComboboxTrigger
          label={targetLangLabel}
          subtitle={i18n.t("popup.targetLang")}
          ariaLabel={i18n.t("popup.targetLang")}
        />
        <ComboboxContent className="w-72 rounded-lg shadow-md">
          <ComboboxInput
            showTrigger={false}
            placeholder={i18n.t("translationHub.searchLanguages")}
          />
          <ComboboxList>
            {(item: LanguageItem<LangCodeISO6393>) => (
              <ComboboxItem key={item.value} value={item}>
                {item.label}
              </ComboboxItem>
            )}
          </ComboboxList>
          <ComboboxEmpty>{i18n.t("translationHub.noLanguagesFound")}</ComboboxEmpty>
        </ComboboxContent>
      </Combobox>
    </section>
  )
}

function AutoLangCell() {
  return (
    <span className="flex items-center rounded-full bg-neutral-200 px-1.5 text-[11px] dark:bg-neutral-800">
      auto
    </span>
  )
}
