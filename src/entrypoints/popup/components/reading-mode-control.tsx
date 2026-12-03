import type { KeyboardEvent } from "react"
import type { TranslationMode } from "@/types/config/translate"
import type { TranslationState } from "@/types/translation-state"
import { useAtom, useAtomValue } from "jotai"
import { useEffect, useState } from "react"
import { storage } from "#imports"
import { Icon } from "@/components/ui/icon"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import { getTranslationStateKey } from "@/utils/constants/storage-keys"
import { i18n } from "@/utils/i18n"
import { sendMessage } from "@/utils/message"
import { cn } from "@/utils/styles/utils"
import {
  activeTabIdAtom,
  activeTranslationStateAtom,
  isPageTranslatedAtom,
} from "../atoms/auto-translate"
import { isIgnoreTabAtom } from "../atoms/ignore"
import { isCurrentSiteInBlacklistAtom, isCurrentSiteInWhitelistAtom } from "../atoms/site-control"

type ReadingMode = "original" | TranslationMode

const MODES: Array<{ value: ReadingMode; icon: string; labelKey: string }> = [
  { value: "original", icon: "tabler:file-text", labelKey: "popup.readingMode.original" },
  { value: "bilingual", icon: "tabler:columns-2", labelKey: "popup.readingMode.bilingual" },
  {
    value: "translationOnly",
    icon: "tabler:language",
    labelKey: "popup.readingMode.translationOnly",
  },
]

const STATUS_LABEL_KEYS = {
  idle: "popup.readingMode.status.idle",
  scanning: "popup.readingMode.status.scanning",
  translating: "popup.readingMode.status.translating",
  completed: "popup.readingMode.status.completed",
  partial: "popup.readingMode.status.partial",
  error: "popup.readingMode.status.error",
} as const

const ERROR_LABEL_KEYS = {
  configuration: "translationError.kind.configuration",
  authentication: "translationError.kind.authentication",
  quota: "translationError.kind.quota",
  rateLimit: "translationError.kind.rateLimit",
  network: "translationError.kind.network",
  provider: "translationError.kind.provider",
  unknown: "translationError.kind.unknown",
} as const

export default function ReadingModeControl() {
  const [isRetrying, setIsRetrying] = useState(false)
  const [isPageTranslated, setIsPageTranslated] = useAtom(isPageTranslatedAtom)
  const activeTabId = useAtomValue(activeTabIdAtom)
  const [translationState, setTranslationState] = useAtom(activeTranslationStateAtom)
  const [translateConfig, setTranslateConfig] = useAtom(configFieldsAtomMap.translate)
  const isIgnoreTab = useAtomValue(isIgnoreTabAtom)
  const { mode: siteControlMode } = useAtomValue(configFieldsAtomMap.siteControl)
  const isCurrentSiteInWhitelist = useAtomValue(isCurrentSiteInWhitelistAtom)
  const isCurrentSiteInBlacklist = useAtomValue(isCurrentSiteInBlacklistAtom)

  const activeMode: ReadingMode = isPageTranslated ? translateConfig.mode : "original"
  const activeModeIndex = Math.max(
    0,
    MODES.findIndex((mode) => mode.value === activeMode),
  )
  const isSiteBlocked =
    siteControlMode === "whitelist" ? !isCurrentSiteInWhitelist : isCurrentSiteInBlacklist
  const isDisabled = isIgnoreTab || isSiteBlocked
  const status = translationState.status ?? (translationState.enabled ? "completed" : "idle")
  const progress = translationState.progress
  const successfulParagraphs = progress
    ? Math.max(0, progress.completed - progress.failed)
    : 0
  const progressPercent = progress?.total
    ? Math.min(100, Math.round((successfulParagraphs / progress.total) * 100))
    : status === "completed"
      ? 100
      : 0
  const showPercent = status !== "idle"

  useEffect(() => {
    if (!activeTabId) return () => {}
    return storage.watch<TranslationState>(getTranslationStateKey(activeTabId), (nextState) => {
      const state = nextState ?? { enabled: false, status: "idle" }
      setTranslationState(state)
      setIsPageTranslated(state.enabled)
    })
  }, [activeTabId, setIsPageTranslated, setTranslationState])

  const setReadingMode = async (nextMode: ReadingMode) => {
    if (nextMode === activeMode || isDisabled) return

    if (!activeTabId) return

    if (nextMode === "original") {
      setIsPageTranslated(false)
      setTranslationState({ enabled: false, status: "idle" })
      await sendMessage("tryToSetEnablePageTranslationByTabId", {
        tabId: activeTabId,
        enabled: false,
      })
      return
    }

    if (translateConfig.mode !== nextMode) {
      await setTranslateConfig({ mode: nextMode })
    }

    if (!isPageTranslated) {
      setIsPageTranslated(true)
      setTranslationState({
        enabled: true,
        status: "scanning",
        progress: { total: 0, completed: 0, failed: 0, active: 0 },
      })
      await sendMessage("tryToSetEnablePageTranslationByTabId", {
        tabId: activeTabId,
        enabled: true,
      })
    }
  }

  const handleSegmentKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isDisabled) return
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return
    event.preventDefault()
    const delta = event.key === "ArrowRight" ? 1 : -1
    const nextIndex = (activeModeIndex + delta + MODES.length) % MODES.length
    const nextMode = MODES[nextIndex]
    if (nextMode) {
      void setReadingMode(nextMode.value)
    }
  }

  const retryFailedParagraphs = async () => {
    if (!activeTabId || isRetrying || !progress?.failed) return
    setIsRetrying(true)
    try {
      await sendMessage("retryFailedPageTranslations", undefined, activeTabId)
    } finally {
      setIsRetrying(false)
    }
  }

  return (
    <section className="reading-mode-card" aria-labelledby="reading-mode-title">
      <div className="reading-mode-heading">
        <div>
          <p id="reading-mode-title" className="popup-section-label">
            {i18n.t("popup.readingMode.title")}
          </p>
          <p className="popup-section-hint">{i18n.t("popup.readingMode.description")}</p>
        </div>
        <span className={cn("reading-status", activeMode !== "original" && "is-active")}>
          <span aria-hidden="true" />
          {i18n.t(STATUS_LABEL_KEYS[status])}
        </span>
      </div>

      <div className="translation-console" data-status={status}>
        <div className="translation-console-copy">
          <span className="translation-console-kicker">
            <span className="translation-console-dot" aria-hidden="true" />
            PAGE / TRANSLATION
          </span>
          <strong>{i18n.t(STATUS_LABEL_KEYS[status])}</strong>
          <small>
            {progress && progress.total > 0
              ? i18n.t("popup.readingMode.progress", [successfulParagraphs, progress.total])
              : i18n.t("popup.readingMode.progressWaiting")}
          </small>
        </div>
        <div
          className={cn("translation-console-number", !showPercent && "is-idle")}
          aria-label={showPercent ? `${progressPercent}%` : i18n.t("popup.readingMode.status.idle")}
        >
          {showPercent ? (
            <>
              {progressPercent.toString().padStart(2, "0")}
              <span>%</span>
            </>
          ) : (
            <span className="translation-console-idle-mark" aria-hidden="true">
              ——
            </span>
          )}
        </div>
        <div className="translation-progress-track" aria-hidden="true">
          <span style={{ width: `${showPercent ? progressPercent : 0}%` }} />
        </div>
        {progress && progress.failed > 0 ? (
          <div className="translation-failure-panel">
            <div className="translation-failure-copy">
              <Icon icon="tabler:alert-triangle" className="size-4 shrink-0" />
              <span>
                <strong>{i18n.t("popup.readingMode.failed", [progress.failed])}</strong>
                {translationState.error ? (
                  <small>{i18n.t(ERROR_LABEL_KEYS[translationState.error.kind])}</small>
                ) : null}
              </span>
            </div>
            <button
              type="button"
              className="translation-retry-button"
              disabled={isRetrying}
              onClick={() => void retryFailedParagraphs()}
            >
              <Icon
                icon={isRetrying ? "tabler:loader-2" : "tabler:refresh"}
                className={cn("size-3.5", isRetrying && "animate-spin")}
              />
              {i18n.t(isRetrying ? "translationError.retrying" : "translationError.retryAll")}
            </button>
          </div>
        ) : null}
      </div>

      <div
        className="reading-mode-segments"
        role="radiogroup"
        aria-label={i18n.t("popup.readingMode.title")}
        onKeyDown={handleSegmentKeyDown}
      >
        <span
          className="reading-mode-indicator"
          aria-hidden="true"
          style={{ transform: `translateX(${activeModeIndex * 100}%)` }}
        />
        {MODES.map((mode) => {
          const selected = activeMode === mode.value
          const label = i18n.t(mode.labelKey as "popup.readingMode.original")
          return (
            <button
              key={mode.value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={isDisabled}
              className={cn("reading-mode-option", selected && "is-selected")}
              onClick={() => void setReadingMode(mode.value)}
            >
              <Icon icon={mode.icon} className="size-4 shrink-0" strokeWidth={1.75} />
              <span>{label}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
