import { useAtomValue } from "jotai"
import { Icon } from "@/components/ui/icon"
import { configFieldsAtomMap } from "@/utils/atoms/config"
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
      innerClassName="flex flex-col gap-8"
    >
      <SelectionTranslationPreview />
      <EnableItem />
      <ActionsSection />
      <DisplaySection />
    </PageLayout>
  )
}

function SelectionTranslationPreview() {
  const { enabled, opacity } = useAtomValue(configFieldsAtomMap.selectionToolbar)
  const previewOpacity = Math.max(0.35, opacity / 100)

  return (
    <section
      className="options-showcase options-showcase--selection"
      data-disabled={!enabled || undefined}
      aria-label={i18n.t("options.selectionToolbar.demoImageAlt")}
    >
      <header className="options-studio-head">
        <div className="options-studio-head__copy">
          <h2>{i18n.t("options.selectionToolbar.demoImageAlt")}</h2>
          <p>{i18n.t("options.selectionToolbar.enable.description")}</p>
        </div>
        <div className="options-studio-head__actions">
          <span className="options-studio-pill" data-active={enabled || undefined}>
            <span className="options-studio-pill__dot" aria-hidden="true" />
            {opacity}%
          </span>
        </div>
      </header>

      <div className="options-showcase__stage options-showcase__stage--selection">
        <div className="selection-demo-passage">
          <p>
            Typography exists to honor content.{" "}
            <mark className="selection-demo-highlight">
              Simplicity is about subtracting the obvious and adding the meaningful.
            </mark>{" "}
            Every detail shapes how calmly a reader moves through a page.
          </p>
          <div className="selection-demo-toolbar" style={{ opacity: previewOpacity }}>
            <Icon icon="ri:translate" className="size-3.5" />
            <span>{i18n.t("options.selectionToolbar.actions.translate.title")}</span>
          </div>
        </div>

        <div className="selection-demo-popover" style={{ opacity: previewOpacity }}>
          <div className="selection-demo-popover__head">
            <span>{i18n.t("action.translation")}</span>
            <span className="selection-demo-popover__icons" aria-hidden="true">
              <Icon icon="tabler:copy" className="size-3.5" />
              <Icon icon="tabler:x" className="size-3.5" />
            </span>
          </div>
          <p className="selection-demo-popover__body">
            简约在于减去显而易见的冗余，并增添真正有意义的部分。
          </p>
        </div>
      </div>
    </section>
  )
}
