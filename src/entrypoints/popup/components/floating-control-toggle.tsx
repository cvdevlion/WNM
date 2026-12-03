import { useAtom } from "jotai"
import { Switch } from "@/components/ui/base-ui/switch"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import { i18n } from "@/utils/i18n"

export function FloatingControlToggle() {
  const [translateConfig, setTranslateConfig] = useAtom(configFieldsAtomMap.translate)

  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[13px] font-medium">
        {i18n.t("options.translation.translationStyle.readingControl")}
      </span>
      <Switch
        checked={translateConfig.readingControl.enabled}
        onCheckedChange={(enabled) => {
          void setTranslateConfig({
            readingControl: { ...translateConfig.readingControl, enabled },
          })
        }}
      />
    </div>
  )
}
