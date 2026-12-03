import type { APIProviderTypes } from "@/types/config/provider"
import { Icon } from "@/components/ui/icon"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import ProviderIcon from "@/components/provider-icon"
import { useTheme } from "@/components/providers/theme-provider"
import { Button } from "@/components/ui/base-ui/button"
import { configAtom, configFieldsAtomMap } from "@/utils/atoms/config"
import { getAPIProvidersConfig } from "@/utils/config/helpers"
import { API_PROVIDER_ITEMS, getProviderItemName } from "@/utils/constants/providers"
import { i18n } from "@/utils/i18n"
import { PROVIDER_CONFIG_SECTION_ID } from "@/utils/navigation"
import { isProviderReady } from "@/utils/provider-readiness"
import { selectedProviderIdAtom } from "../providers-config/atoms"
import { addProvider } from "../providers-config/utils"

const RECOMMENDED_PROVIDERS = ["deepseek", "openai", "openai-compatible", "ollama"] as const
type RecommendedProvider = (typeof RECOMMENDED_PROVIDERS)[number]

const PROVIDER_COPY_KEYS: Record<
  RecommendedProvider,
  "deepseek" | "openai" | "compatible" | "ollama"
> = {
  deepseek: "deepseek",
  openai: "openai",
  "openai-compatible": "compatible",
  ollama: "ollama",
}

export function ProviderSetupGuide() {
  const { theme } = useTheme()
  const config = useAtomValue(configAtom)
  const [providersConfig, setProvidersConfig] = useAtom(configFieldsAtomMap.providersConfig)
  const setTranslateConfig = useSetAtom(configFieldsAtomMap.translate)
  const [selectedProviderId, setSelectedProviderId] = useAtom(selectedProviderIdAtom)
  const apiProviders = getAPIProvidersConfig(providersConfig)
  const selectedProvider = apiProviders.find(({ id }) => id === selectedProviderId)
  const selectedIsReady = isProviderReady(selectedProvider)
  const selectedIsActive = selectedProvider?.id === config.translate.providerId

  const focusEditor = () => {
    requestAnimationFrame(() => {
      document.getElementById(PROVIDER_CONFIG_SECTION_ID)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      })
    })
  }

  const selectProvider = async (providerType: APIProviderTypes) => {
    const existingProvider = apiProviders.find(({ provider }) => provider === providerType)
    if (existingProvider) {
      setSelectedProviderId(existingProvider.id)
    } else {
      await addProvider(providerType, providersConfig, setProvidersConfig, setSelectedProviderId)
    }
    focusEditor()
  }

  const activateProvider = async () => {
    if (!selectedProvider) return
    await setTranslateConfig({ providerId: selectedProvider.id })
  }

  const currentStep = !selectedProvider ? 1 : !selectedIsReady ? 2 : 3

  return (
    <section className="provider-setup-guide" aria-labelledby="provider-setup-title">
      <div className="provider-setup-intro">
        <div>
          <p className="options-eyebrow">{i18n.t("options.apiProviders.setupGuide.eyebrow")}</p>
          <h2 id="provider-setup-title">{i18n.t("options.apiProviders.setupGuide.title")}</h2>
          <p>{i18n.t("options.apiProviders.setupGuide.description")}</p>
        </div>
        <div className="provider-privacy-note">
          <Icon icon="tabler:shield-lock" className="size-5" aria-hidden="true" />
          <span>{i18n.t("options.apiProviders.setupGuide.localOnly")}</span>
        </div>
      </div>

      <ol
        className="provider-setup-steps"
        aria-label={i18n.t("options.apiProviders.setupGuide.title")}
      >
        {(["choose", "configure", "activate"] as const).map((step, index) => {
          const stepNumber = index + 1
          const state =
            stepNumber < currentStep
              ? "complete"
              : stepNumber === currentStep
                ? "current"
                : "upcoming"
          return (
            <li key={step} data-state={state}>
              <span className="provider-step-number">
                {state === "complete" ? (
                  <Icon icon="tabler:check" aria-hidden="true" />
                ) : (
                  stepNumber
                )}
              </span>
              <span>{i18n.t(`options.apiProviders.setupGuide.${step}`)}</span>
            </li>
          )
        })}
      </ol>

      <div className="provider-choice-grid">
        {RECOMMENDED_PROVIDERS.map((providerType, index) => {
          const existingProvider = apiProviders.find(({ provider }) => provider === providerType)
          const isSelected = existingProvider?.id === selectedProviderId
          const isActive = existingProvider?.id === config.translate.providerId
          return (
            <button
              key={providerType}
              type="button"
              className="provider-choice-card"
              data-selected={isSelected || undefined}
              onClick={() => void selectProvider(providerType)}
            >
              <span className="provider-choice-index">0{index + 1}</span>
              <ProviderIcon
                logo={API_PROVIDER_ITEMS[providerType].logo(theme)}
                name={getProviderItemName(providerType)}
                size="base"
                textClassName="text-sm font-semibold"
              />
              <span className="provider-choice-description">
                {i18n.t(
                  `options.apiProviders.setupGuide.providers.${PROVIDER_COPY_KEYS[providerType]}`,
                )}
              </span>
              <span className="provider-choice-state">
                {isActive ? (
                  <>
                    <Icon icon="tabler:circle-check-filled" aria-hidden="true" />
                    {i18n.t("options.apiProviders.setupGuide.active")}
                  </>
                ) : isSelected ? (
                  <>
                    <Icon icon="tabler:arrow-down" aria-hidden="true" />
                    {i18n.t("options.apiProviders.setupGuide.selected")}
                  </>
                ) : existingProvider ? (
                  i18n.t("options.apiProviders.setupGuide.configured")
                ) : (
                  i18n.t("options.apiProviders.setupGuide.select")
                )}
              </span>
            </button>
          )
        })}
      </div>

      {selectedProvider && (
        <div className="provider-setup-action" data-ready={selectedIsReady || undefined}>
          <span className="provider-setup-action-icon">
            <Icon
              icon={selectedIsReady ? "tabler:circle-check" : "tabler:key"}
              aria-hidden="true"
            />
          </span>
          <div>
            <strong>
              {selectedIsReady
                ? i18n.t("options.apiProviders.setupGuide.readyTitle")
                : i18n.t("options.apiProviders.setupGuide.needsConfiguration")}
            </strong>
            <p>
              {selectedIsReady
                ? i18n.t("options.apiProviders.setupGuide.readyDescription")
                : i18n.t("options.apiProviders.setupGuide.configurationDescription")}
            </p>
          </div>
          {selectedIsReady && !selectedIsActive ? (
            <Button className="provider-setup-cta" onClick={() => void activateProvider()}>
              {i18n.t("options.apiProviders.setupGuide.activateAction")}
              <Icon icon="tabler:arrow-right" className="size-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button variant="outline" className="provider-setup-cta" onClick={focusEditor}>
              {selectedIsActive
                ? i18n.t("options.apiProviders.setupGuide.reviewAction")
                : i18n.t("options.apiProviders.setupGuide.configureAction")}
              <Icon icon="tabler:arrow-down" className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      )}
    </section>
  )
}
