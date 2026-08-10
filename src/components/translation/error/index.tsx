import type { TranslationErrorInfo } from "@/types/translation-state"
import { ErrorButton } from "./error-button"
import { RetryButton } from "./retry-button"

export function TranslationError({
  error,
  failureId,
}: {
  nodes: ChildNode[]
  error: TranslationErrorInfo
  failureId: string
}) {
  return (
    <div className="notranslate inline-flex items-center justify-center gap-1 px-1.5">
      <RetryButton failureId={failureId} />
      <ErrorButton error={error} />
    </div>
  )
}
