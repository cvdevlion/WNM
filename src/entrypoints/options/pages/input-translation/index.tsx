import { useAtomValue } from "jotai"
import { useState } from "react"
import ProviderSelector from "@/components/llm-providers/provider-selector"
import { SetApiKeyWarning } from "@/components/llm-providers/set-api-key-warning"
import { useFeatureProvider } from "@/components/llm-providers/use-feature-providers"
import { Icon } from "@/components/ui/icon"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import { i18n } from "@/utils/i18n"
import { ConfigItem } from "../../components/config-item"
import { ConfigSection } from "../../components/config-section"
import { PageLayout } from "../../components/page-layout"
import { SELECT_CONTENT_PROPS } from "../../components/select-content-props"
import { LanguagesSection } from "./languages"
import { TriggerSection } from "./trigger"

export function InputTranslationPage() {
  return (
    <PageLayout
      title={i18n.t("options.inputTranslation.title")}
      description={i18n.t("options.inputTranslation.pageDescription")}
      innerClassName="flex flex-col gap-8"
    >
      <InputTranslationGuide />
      <TriggerSection />
      <LanguagesSection />
      <InputProviderSection />
    </PageLayout>
  )
}

function InputProviderSection() {
  const { providers, providerId, providerConfig, setProviderId } =
    useFeatureProvider("inputTranslation")

  return (
    <ConfigSection
      id="input-translation-provider"
      title={i18n.t("options.apiProviders.featureProviders.title")}
    >
      <ConfigItem
        title={
          <span className="flex flex-wrap items-center gap-2">
            {i18n.t("options.apiProviders.featureProviders.features.inputTranslation")}
            <SetApiKeyWarning providerConfig={providerConfig} />
          </span>
        }
        description={i18n.t(
          "options.apiProviders.featureProviders.descriptions.inputTranslation",
        )}
      >
        <ProviderSelector
          providers={providers}
          value={providerId}
          onChange={setProviderId}
          triggerSize="sm"
          selectContentProps={SELECT_CONTENT_PROPS}
        />
      </ConfigItem>
    </ConfigSection>
  )
}

function InputTranslationGuide() {
  const { enabled } = useAtomValue(configFieldsAtomMap.inputTranslation)
  const [translatedDemo, setTranslatedDemo] = useState(false)

  return (
    <section
      className="options-showcase options-showcase--input"
      aria-labelledby="input-translation-guide-title"
    >
      <header className="options-studio-head">
        <div className="options-studio-head__copy">
          <h2 id="input-translation-guide-title">
            {i18n.t("options.inputTranslation.guide.title")}
          </h2>
          <p>{i18n.t("options.inputTranslation.pageDescription")}</p>
        </div>
        <div className="options-studio-head__actions">
          <span className="options-studio-pill" data-active={enabled || undefined}>
            <span className="options-studio-pill__dot" aria-hidden="true" />
            Space × 3
          </span>
        </div>
      </header>

      <div className="input-demo-stage">
        <div className="input-demo-composer" data-translated={translatedDemo || undefined}>
          <span className="input-demo-text">
            {translatedDemo
              ? "Would 10:00 AM tomorrow work for a quick design review?"
              : "请问明天上午十点方便一起过一下设计稿吗？"}
          </span>
          <span className="input-preview-caret" aria-hidden="true" />
        </div>
        <button
          type="button"
          className="input-demo-trigger"
          onClick={() => setTranslatedDemo((prev) => !prev)}
        >
          <kbd>Space</kbd>
          <span>×3</span>
          <Icon icon="tabler:arrows-exchange" className="size-3.5" />
        </button>
      </div>

      <div className="input-translation-guide__body">
        <ol className="input-translation-guide__steps">
          {(["write", "trigger", "review"] as const).map((step, index) => (
            <li key={step}>
              <span className="input-translation-guide__number">0{index + 1}</span>
              <div>
                <strong>{i18n.t(`options.inputTranslation.guide.steps.${step}.title`)}</strong>
                <p>{i18n.t(`options.inputTranslation.guide.steps.${step}.description`)}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="input-translation-guide__note">
          {i18n.t("options.inputTranslation.guide.note")}
        </p>
      </div>
    </section>
  )
}
