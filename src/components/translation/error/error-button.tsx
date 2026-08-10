import type { TranslationErrorInfo } from "@/types/translation-state"
import { IconAlertCircle } from "@tabler/icons-react"
import { use } from "react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/base-ui/alert"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/base-ui/hover-card"
import { ShadowWrapperContext } from "@/utils/react-shadow-host/create-shadow-host"
import { i18n } from "@/utils/i18n"

const ERROR_KIND_LABELS = {
  configuration: "translationError.kind.configuration",
  authentication: "translationError.kind.authentication",
  quota: "translationError.kind.quota",
  rateLimit: "translationError.kind.rateLimit",
  network: "translationError.kind.network",
  provider: "translationError.kind.provider",
  unknown: "translationError.kind.unknown",
} as const

export function ErrorButton({ error }: { error: TranslationErrorInfo }) {
  const shadowWrapper = use(ShadowWrapperContext)

  return (
    <HoverCard>
      <HoverCardTrigger
        delay={0}
        closeDelay={0}
        render={
          <IconAlertCircle className="size-4 cursor-pointer text-destructive hover:text-destructive/90" />
        }
      />
      <HoverCardContent container={shadowWrapper} className="notranslate w-64" render={<Alert />}>
        <IconAlertCircle className="size-4 text-red-500!" />
        <AlertTitle>{i18n.t("translationError.title")}</AlertTitle>
        <AlertDescription className="break-all">
          {error.statusCode ? <StatusCode statusCode={error.statusCode} /> : null}
          <p className="text-zinc-900 dark:text-zinc-100">
            {i18n.t(ERROR_KIND_LABELS[error.kind])}
          </p>
        </AlertDescription>
      </HoverCardContent>
    </HoverCard>
  )
}

function StatusCode({ statusCode }: { statusCode: number }) {
  const getStatusCodeColor = (code: number) => {
    const firstDigit = Math.floor(code / 100)
    switch (firstDigit) {
      case 2:
        return "bg-green-500" // 2xx - Success
      case 3:
        return "bg-blue-500" // 3xx - Redirection
      case 4:
        return "bg-yellow-500" // 4xx - Client Error
      case 5:
        return "bg-red-500" // 5xx - Server Error
      default:
        return "bg-gray-500" // Unknown
    }
  }

  return (
    <div className="mb-2 flex items-center gap-2">
      <div className={`h-2 w-2 rounded-full ${getStatusCodeColor(statusCode)}`} />
      <span className="text-sm font-medium">
        {i18n.t("translationError.statusCode")}:
        {statusCode}
      </span>
    </div>
  )
}
