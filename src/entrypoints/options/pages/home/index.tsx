import { Icon } from "@iconify/react"
import { Link } from "react-router"
import { APP_NAME } from "@/utils/constants/app"
import { i18n } from "@/utils/i18n"
import { PageLayout } from "../../components/page-layout"

const DESTINATIONS = [
  {
    to: "/api-providers",
    icon: "tabler:server-cog",
    titleKey: "options.apiProviders.title",
    descriptionKey: "options.home.providersDescription",
    tone: "teal",
  },
  {
    to: "/page-translation",
    icon: "tabler:language",
    titleKey: "options.translation.title",
    descriptionKey: "options.home.translationDescription",
    tone: "orange",
  },
  {
    to: "/preference",
    icon: "tabler:adjustments-horizontal",
    titleKey: "options.preference.title",
    descriptionKey: "options.home.preferenceDescription",
    tone: "blue",
  },
] as const

export function HomePage() {
  return (
    <PageLayout
      title={i18n.t("options.home.title")}
      description={i18n.t("options.home.description")}
      innerClassName="flex flex-col gap-8"
      className="options-home-page"
    >
      <section className="options-home-hero">
        <div className="options-home-mark">
          <img src="/icon/96.png" alt="" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="options-eyebrow">{APP_NAME}</p>
          <h2>{i18n.t("options.home.heroTitle")}</h2>
        </div>
      </section>

      <div className="options-destination-grid">
        {DESTINATIONS.map((destination, index) => (
          <Link
            key={destination.to}
            to={destination.to}
            className="options-destination-card"
            data-tone={destination.tone}
          >
            <span className="options-destination-number">0{index + 1}</span>
            <span className="options-destination-icon">
              <Icon icon={destination.icon} className="size-5" />
            </span>
            <span className="options-destination-copy">
              <strong>{i18n.t(destination.titleKey)}</strong>
              <small>{i18n.t(destination.descriptionKey)}</small>
            </span>
            <Icon icon="tabler:arrow-up-right" className="options-destination-arrow size-5" />
          </Link>
        ))}
      </div>
    </PageLayout>
  )
}
