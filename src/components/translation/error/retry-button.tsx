import { IconReload } from "@tabler/icons-react"
import { use } from "react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/base-ui/tooltip"
import { retryFailedTranslationUnit } from "@/utils/host/translate/retry-failed-translations"
import { i18n } from "@/utils/i18n"
import { ShadowWrapperContext } from "@/utils/react-shadow-host/create-shadow-host"

export function RetryButton({ failureId }: { failureId: string }) {
  const shadowWrapper = use(ShadowWrapperContext)

  const handleRetry = async () => {
    await retryFailedTranslationUnit(failureId)
  }

  return (
    <Tooltip>
      <TooltipTrigger render={<button type="button" onClick={handleRetry} />}>
        <IconReload className="size-4 text-blue-500 hover:text-blue-600 dark:hover:text-blue-400" />
      </TooltipTrigger>
      <TooltipContent container={shadowWrapper} side="bottom" className="notranslate">
        {i18n.t("translationError.retry")}
      </TooltipContent>
    </Tooltip>
  )
}
