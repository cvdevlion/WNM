import { Icon } from "@iconify/react"
import { i18n } from "@/utils/i18n"
import { PageLayout } from "../../components/page-layout"
import { ActionsSection } from "./actions"
import { DisplaySection } from "./display"
import { EnableItem } from "./enable-item"

export function SelectionToolbarPage() {
  return (
    <PageLayout
      title={i18n.t("options.selectionToolbar.title")}
      description={i18n.t("options.selectionToolbar.focusedDescription")}
      innerClassName="flex flex-col gap-10"
    >
      <SelectionTranslationPreview />
      <EnableItem />
      <ActionsSection />
      <DisplaySection />
    </PageLayout>
  )
}

function SelectionTranslationPreview() {
  return (
    <div className="feature-workbench selection-translation-preview" aria-hidden="true">
      <div className="feature-workbench-index">SELECTION / 02</div>
      <div className="selection-preview-copy">
        <span />
        <span className="is-selected" />
        <span />
      </div>
      <div className="selection-preview-toolbar">
        <Icon icon="ri:translate" />
        <span>{i18n.t("options.selectionToolbar.actions.translate.title")}</span>
      </div>
      <div className="selection-preview-card">
        <strong>{i18n.t("options.selectionToolbar.title")}</strong>
        <span />
        <span />
      </div>
    </div>
  )
}
