import type { APIProviderTypes } from "@/types/config/provider"
import ProviderIcon from "@/components/provider-icon"
import { useTheme } from "@/components/providers/theme-provider"
import { Button } from "@/components/ui/base-ui/button"
import { PROVIDER_ITEMS, getProviderItemName } from "@/utils/constants/providers"
import { i18n } from "@/utils/i18n"

export function ConfigHeader({
  providerType,
  apiKey,
}: {
  providerType: APIProviderTypes
  apiKey?: string
}) {
  const { theme } = useTheme()
  const providerItem = PROVIDER_ITEMS[providerType]
  const sponsorReferUrl = providerItem.sponsor?.sponsoring
    ? providerItem.sponsor.referUrl
    : undefined
  const providerWebsiteUrl = sponsorReferUrl ?? providerItem.website
  const hasAPIKey = typeof apiKey === "string" && apiKey.length > 0
  const shouldShowSponsorCTA = sponsorReferUrl && !hasAPIKey

  return (
    <div className="flex items-start justify-between">
      <a
        href={providerWebsiteUrl}
        className="flex items-center gap-2"
        target="_blank"
        rel="noreferrer"
      >
        <ProviderIcon
          logo={providerItem.logo(theme)}
          name={getProviderItemName(providerType)}
          size="base"
          className="group hover:cursor-pointer"
          textClassName="font-medium group-hover:text-link"
        />
      </a>
      {shouldShowSponsorCTA && (
        <Button
          variant="brand"
          size="sm"
          render={<a href={sponsorReferUrl} target="_blank" rel="noreferrer" />}
        >
          {i18n.t("options.apiProviders.sponsorCta")}
        </Button>
      )}
    </div>
  )
}
