import { Icon } from "@/components/ui/icon"
import ProviderSelector from "@/components/llm-providers/provider-selector"
import { SetApiKeyWarning } from "@/components/llm-providers/set-api-key-warning"
import { useFeatureProvider } from "@/components/llm-providers/use-feature-providers"
import { i18n } from "@/utils/i18n"
import { buildProviderConfigRoute, openOptionsPage } from "@/utils/navigation"
import { isProviderReady } from "@/utils/provider-readiness"

export default function ProvidersField() {
  const { providers, providerId, providerConfig, setProviderId } = useFeatureProvider("translate")
  const isReady = isProviderReady(providerConfig)

  return (
    <section className="provider-card" aria-labelledby="provider-title">
      <div className="provider-copy">
        <span className="provider-spark" aria-hidden="true">
          <Icon icon="tabler:sparkles" className="size-4" />
        </span>
        <div>
          <div className="provider-title-row">
            <p id="provider-title" className="popup-section-label">
              {i18n.t("popup.providers.title")}
            </p>
            <span className="provider-readiness" data-ready={isReady || undefined}>
              <span aria-hidden="true" />
              {isReady ? i18n.t("popup.providers.ready") : i18n.t("popup.providers.needsSetup")}
            </span>
          </div>
          <p className="popup-section-hint">{i18n.t("popup.providers.description")}</p>
        </div>
      </div>
      <div className="provider-actions">
        <ProviderSelector
          providers={providers}
          value={providerId}
          onChange={setProviderId}
          className="provider-selector"
          triggerSize="sm"
        />
        <button
          type="button"
          className="provider-settings"
          aria-label={i18n.t("popup.providers.open")}
          onClick={() => void openOptionsPage({ route: buildProviderConfigRoute(providerId) })}
        >
          <Icon icon="tabler:adjustments-horizontal" className="size-4" />
        </button>
      </div>
      <SetApiKeyWarning providerConfig={providerConfig} />
    </section>
  )
}
