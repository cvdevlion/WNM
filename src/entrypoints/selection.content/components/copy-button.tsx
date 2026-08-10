import { IconAlertCircle, IconCheck, IconCopy } from "@tabler/icons-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { buttonVariants } from "@/components/ui/base-ui/button"
import { i18n } from "@/utils/i18n"
import { cn } from "@/utils/styles/utils"
import { SelectionPopoverTooltip, useSelectionTooltipState } from "./selection-tooltip"

type CopyState = "idle" | "copied" | "failed"

export function CopyButton({
  className,
  copiedLabel = i18n.t("action.copied"),
  failedLabel = i18n.t("action.copyFailed"),
  icon,
  label = i18n.t("action.copy"),
  text,
}: {
  className?: string
  copiedLabel?: string
  failedLabel?: string
  icon?: React.ReactNode
  label?: string
  text: string | undefined
}) {
  const [copyState, setCopyState] = useState<CopyState>("idle")
  const {
    handlePress,
    onOpenChange: handleTooltipOpenChange,
    open: tooltipOpen,
  } = useSelectionTooltipState()
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const handleCopy = useCallback(async () => {
    if (!text) return

    try {
      await navigator.clipboard.writeText(text)
      setCopyState("copied")
    } catch {
      setCopyState("failed")
    } finally {
      handlePress()
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(setCopyState, 1500, "idle")
    }
  }, [handlePress, text])

  const actionLabel =
    copyState === "copied" ? copiedLabel : copyState === "failed" ? failedLabel : label

  return (
    <SelectionPopoverTooltip
      content={actionLabel}
      open={tooltipOpen}
      onOpenChange={handleTooltipOpenChange}
      render={
        <button
          type="button"
          className={cn(buttonVariants({ variant: "ghost-secondary", size: "icon-sm" }), className)}
          onClick={() => void handleCopy()}
          disabled={!text}
          aria-label={actionLabel}
          title={actionLabel}
        />
      }
    >
      {copyState === "copied" ? (
        <IconCheck className="text-green-500" />
      ) : copyState === "failed" ? (
        <IconAlertCircle className="text-red-500" />
      ) : (
        icon ?? <IconCopy />
      )}
    </SelectionPopoverTooltip>
  )
}
