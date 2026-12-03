import { useAtom } from "jotai"
import { Switch } from "@/components/ui/base-ui/switch"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import { i18n } from "@/utils/i18n"
import { ConfigItem } from "../../components/config-item"

export function EnableItem() {
  const [selectionToolbar, setSelectionToolbar] = useAtom(configFieldsAtomMap.selectionToolbar)

  return (
    <section className="options-section options-enable-card">
      <ConfigItem
        id="selection-toolbar-toggle"
        title={i18n.t("options.selectionToolbar.enable.title")}
        description={i18n.t("options.selectionToolbar.enable.description")}
      >
        <Switch
          checked={selectionToolbar.enabled}
          onCheckedChange={(checked) => {
            void setSelectionToolbar({ ...selectionToolbar, enabled: checked })
          }}
        />
      </ConfigItem>
    </section>
  )
}
