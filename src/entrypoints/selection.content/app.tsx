import { useAtomValue } from "jotai"
import { useEffect } from "react"
import { ToastProvider } from "@/components/ui/base-ui/toast"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import {
  SELECTION_CONTENT_OVERLAY_LAYERS,
  SELECTION_CONTENT_OVERLAY_ROOT_ATTRIBUTE,
} from "./overlay-layers"
import { useInputTranslation } from "./input-translation"
import { SelectionToolbar } from "./selection-toolbar"
import { SelectionTranslationProvider } from "./selection-toolbar/translate-button/provider"

export default function App({
  uiContainer,
  portalContainer,
}: {
  uiContainer: HTMLElement
  portalContainer: ShadowRoot
}) {
  const opacity = useAtomValue(configFieldsAtomMap.selectionToolbar).opacity / 100

  useInputTranslation()

  useEffect(() => {
    uiContainer.style.setProperty("--rf-selection-opacity", String(opacity))

    return () => {
      uiContainer.style.removeProperty("--rf-selection-opacity")
    }
  }, [opacity, uiContainer])

  return (
    <ToastProvider
      portalProps={{ container: portalContainer }}
      viewportProps={{
        className: SELECTION_CONTENT_OVERLAY_LAYERS.selectionOverlay,
        ...{ [SELECTION_CONTENT_OVERLAY_ROOT_ATTRIBUTE]: "" },
      }}
    >
      <SelectionTranslationProvider>
        <SelectionToolbar />
      </SelectionTranslationProvider>
    </ToastProvider>
  )
}
