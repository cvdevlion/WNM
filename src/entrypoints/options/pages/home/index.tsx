import { useAtom } from "jotai"
import { Link } from "react-router"
import { Switch } from "@/components/ui/base-ui/switch"
import { Icon } from "@/components/ui/icon"
import { configFieldsAtomMap } from "@/utils/atoms/config"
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
  const [translateConfig, setTranslateConfig] = useAtom(configFieldsAtomMap.translate)
  const [selectionToolbar, setSelectionToolbar] = useAtom(configFieldsAtomMap.selectionToolbar)
  const [inputTranslation, setInputTranslation] = useAtom(configFieldsAtomMap.inputTranslation)

  const quickControls = [
    {
      id: "floating-control",
      icon: "tabler:columns-2",
      title: i18n.t("options.translation.translationStyle.readingControl"),
      description: i18n.t("options.translation.translationStyle.readingControlDescription"),
      to: "/page-translation",
      checked: translateConfig.readingControl.enabled,
      onChange: (enabled: boolean) => {
        void setTranslateConfig({
          readingControl: { ...translateConfig.readingControl, enabled },
        })
      },
    },
    {
      id: "selection-toolbar",
      icon: "tabler:select",
      title: i18n.t("options.selectionToolbar.title"),
      description: i18n.t("options.selectionToolbar.enable.description"),
      to: "/selection-toolbar",
      checked: selectionToolbar.enabled,
      onChange: (enabled: boolean) => {
        void setSelectionToolbar({ ...selectionToolbar, enabled })
      },
    },
    {
      id: "hover-translation",
      icon: "tabler:sparkles",
      title: i18n.t("options.translation.hoverTranslation.title"),
      description: i18n.t("options.translation.hoverTranslation.enable.description"),
      to: "/page-translation",
      checked: translateConfig.node.enabled,
      onChange: (enabled: boolean) => {
        void setTranslateConfig({ node: { ...translateConfig.node, enabled } })
      },
    },
    {
      id: "input-translation",
      icon: "tabler:cursor-text",
      title: i18n.t("options.inputTranslation.title"),
      description: i18n.t("options.inputTranslation.pageDescription"),
      to: "/input-translation",
      checked: inputTranslation.enabled,
      onChange: (enabled: boolean) => {
        void setInputTranslation({ ...inputTranslation, enabled })
      },
    },
  ]

  return (
    <PageLayout
      title={i18n.t("options.home.title")}
      description={i18n.t("options.home.description")}
      innerClassName="flex flex-col gap-7"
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

      <section className="options-quick-deck" aria-label={i18n.t("options.home.title")}>
        <div className="options-quick-deck__grid">
          {quickControls.map((control) => (
            <div
              key={control.id}
              className="options-quick-card"
              data-active={control.checked || undefined}
            >
              <div className="options-quick-card__head">
                <span className="options-quick-card__icon">
                  <Icon icon={control.icon} className="size-4" strokeWidth={1.8} />
                </span>
                <Switch
                  checked={control.checked}
                  onCheckedChange={control.onChange}
                  aria-label={control.title}
                />
              </div>
              <Link to={control.to} className="options-quick-card__copy">
                <strong>{control.title}</strong>
                <small>{control.description}</small>
              </Link>
            </div>
          ))}
        </div>
      </section>
    </PageLayout>
  )
}
