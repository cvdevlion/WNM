import type { ThinkingSnapshot } from "@/types/background-stream"
import { IconCopyPlus } from "@tabler/icons-react"
import { Activity } from "react"
import { Thinking } from "@/components/thinking"
import { i18n } from "@/utils/i18n"
import { CopyButton } from "../../components/copy-button"
import { SelectionSourceContent } from "../../components/selection-source-content"

interface TranslationContentProps {
  selectionContent: string | null | undefined
  translatedText: string | undefined
  isTranslating: boolean
  thinking: ThinkingSnapshot | null
}

export function TranslationContent({
  selectionContent,
  translatedText,
  isTranslating,
  thinking,
}: TranslationContentProps) {
  const showLoadingSkeleton = isTranslating && !thinking && !translatedText
  const showStreamingIndicator = isTranslating && !thinking && Boolean(translatedText)
  const bilingualText =
    selectionContent && translatedText ? `${selectionContent}\n\n${translatedText}` : undefined

  return (
    <div
      className="selection-translation-card p-4"
      data-status={isTranslating ? "loading" : "idle"}
    >
      <SelectionSourceContent text={selectionContent} separatorClassName="mb-3" />
      <div
        className="selection-translation-result space-y-2.5"
        aria-live="polite"
        aria-busy={isTranslating}
      >
        <div className="selection-translation-kicker">
          <span>{i18n.t("action.translation")}</span>
          {isTranslating && (
            <span className="selection-translation-status-dot" aria-hidden="true" />
          )}
        </div>
        {thinking && <Thinking status={thinking.status} content={thinking.text} />}
        {showLoadingSkeleton ? (
          <div className="selection-skeleton" aria-label="Loading translation">
            <span className="selection-skeleton__line" style={{ width: "92%" }} />
            <span className="selection-skeleton__line" style={{ width: "78%" }} />
            <span className="selection-skeleton__line" style={{ width: "54%" }} />
          </div>
        ) : (
          <p className="selection-translation-output text-sm [overflow-wrap:anywhere] break-words whitespace-pre-wrap">
            {translatedText}
            {showStreamingIndicator && (
              <span className="selection-streaming-caret" aria-hidden="true" />
            )}
          </p>
        )}
        <Activity mode={translatedText ? "visible" : "hidden"}>
          <div className="selection-translation-actions flex items-center gap-1">
            <CopyButton text={translatedText} />
            <CopyButton
              text={bilingualText}
              label={i18n.t("action.copyBilingual")}
              icon={<IconCopyPlus />}
            />
          </div>
        </Activity>
      </div>
    </div>
  )
}
