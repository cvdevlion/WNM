import ProviderSelector from "@/components/llm-providers/provider-selector"
import { SetApiKeyWarning } from "@/components/llm-providers/set-api-key-warning"
import { useFeatureProvider } from "@/components/llm-providers/use-feature-providers"
import { i18n } from "@/utils/i18n"
import { ConfigItem } from "../../../components/config-item"
import { ConfigSection } from "../../../components/config-section"
import { SELECT_CONTENT_PROPS } from "../../../components/select-content-props"

export function FeatureProvidersConfig() {
  const { providers, providerId, providerConfig, setProviderId } = useFeatureProvider("translate")

  return (
    <ConfigSection
      id="feature-providers"
      title={i18n.t("options.apiProviders.featureProviders.title")}
    >
      <ConfigItem
        title={
          <span className="flex flex-wrap items-center gap-2">
            {i18n.t("options.apiProviders.featureProviders.features.translate")}
            <SetApiKeyWarning providerConfig={providerConfig} />
          </span>
        }
        description={i18n.t("options.apiProviders.featureProviders.descriptions.translate")}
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
