import { useAtom } from "jotai"
import ProviderSelector from "@/components/llm-providers/provider-selector"
import { SetApiKeyWarning } from "@/components/llm-providers/set-api-key-warning"
import { useFeatureProvider } from "@/components/llm-providers/use-feature-providers"
import { Switch } from "@/components/ui/base-ui/switch"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import { i18n } from "@/utils/i18n"
import { ConfigItem } from "../../../components/config-item"
import { ConfigSection } from "../../../components/config-section"
import { SELECT_CONTENT_PROPS } from "../../../components/select-content-props"

/** What the toolbar can do with a selection: the two built-in buttons, and the save prompt. */
export function ActionsSection() {
  const [selectionToolbar, setSelectionToolbar] = useAtom(configFieldsAtomMap.selectionToolbar)
  const { features } = selectionToolbar
  const { providers, providerId, providerConfig, setProviderId } = useFeatureProvider(
    "selectionToolbar.translate",
  )

  const setTranslationEnabled = (enabled: boolean) => {
    void setSelectionToolbar({
      ...selectionToolbar,
      features: {
        ...features,
        translate: { ...features.translate, enabled },
      },
    })
  }

  return (
    <ConfigSection
      id="selection-toolbar-actions"
      title={i18n.t("options.selectionToolbar.actions.title")}
    >
      <ConfigItem
        id="selection-toolbar-translate"
        title={i18n.t("options.selectionToolbar.actions.translate.title")}
        description={i18n.t("options.selectionToolbar.actions.translate.description")}
      >
        <Switch
          checked={features.translate.enabled}
          onCheckedChange={setTranslationEnabled}
        />
      </ConfigItem>
      <ConfigItem
        id="selection-toolbar-provider"
        title={
          <span className="flex flex-wrap items-center gap-2">
            {i18n.t("options.apiProviders.featureProviders.features.selectionToolbar_translate")}
            <SetApiKeyWarning providerConfig={providerConfig} />
          </span>
        }
        description={i18n.t(
          "options.apiProviders.featureProviders.descriptions.selectionToolbar_translate",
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
