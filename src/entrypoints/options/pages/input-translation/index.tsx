import ProviderSelector from "@/components/llm-providers/provider-selector"
import { SetApiKeyWarning } from "@/components/llm-providers/set-api-key-warning"
import { useFeatureProvider } from "@/components/llm-providers/use-feature-providers"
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
      innerClassName="flex flex-col gap-10"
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
  return (
    <section className="input-translation-guide" aria-labelledby="input-translation-guide-title">
      <p className="options-eyebrow" id="input-translation-guide-title">
        {i18n.t("options.inputTranslation.guide.title")}
      </p>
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
    </section>
  )
}
