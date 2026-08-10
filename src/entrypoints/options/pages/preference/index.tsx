import { i18n } from "@/utils/i18n"
import { ConfigSection } from "../../components/config-section"
import { PageLayout } from "../../components/page-layout"
import { EnableItem as ContextMenuEnableItem } from "../context-menu/enable-item"
import { AppearanceAndLanguageSection } from "./appearance-and-language"
import { ConfigManagementSection } from "./config"
import { ExtensionActivationSection } from "./extension-activation"
import { UserExperienceSection } from "./user-experience"

export function PreferencePage() {
  return (
    <PageLayout
      title={i18n.t("options.preference.title")}
      description={i18n.t("options.preference.pageDescription")}
      innerClassName="flex flex-col gap-10"
    >
      <AppearanceAndLanguageSection />
      <ExtensionActivationSection />
      <ConfigSection title={i18n.t("options.contextMenu.title")}>
        <ContextMenuEnableItem />
      </ConfigSection>
      <ConfigManagementSection />
      <UserExperienceSection />
    </PageLayout>
  )
}
