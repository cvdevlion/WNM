import { IconX } from "@tabler/icons-react"
import { useSetAtom } from "jotai"
import { isSelectionToolbarVisibleAtom } from "./atoms"

export const DropEvent = "rf-dropdown-change"

export function CloseButton() {
  const setIsVisible = useSetAtom(isSelectionToolbarVisibleAtom)

  return (
    <button
      type="button"
      title="Close selection toolbar"
      aria-label="Close selection toolbar"
      className="selection-toolbar-close"
      onMouseDown={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
      onClick={() => setIsVisible(false)}
    >
      <IconX className="size-3" />
    </button>
  )
}
