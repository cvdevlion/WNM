import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react"
import type { Browser } from "#imports"
import type { Config } from "@/types/config/config"
import type { TranslationMode } from "@/types/config/translate"
import type { TranslationState } from "@/types/translation-state"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { browser, storage } from "#imports"
import { ReadingControlEmblem } from "@/components/reading-control-emblem"
import { resolveReadingControlConfig } from "@/types/config/translate"
import { getLocalConfig, patchLocalConfig } from "@/utils/config/storage"
import { i18n } from "@/utils/i18n"
import { getLanguageName } from "@/utils/language-labels"
import { onMessage, sendMessage } from "@/utils/message"
import { matchDomainPattern } from "@/utils/url"
import {
  clampReadingControlPosition,
  hasExceededReadingControlDragThreshold,
  type ReadingControlPosition,
  READING_CONTROL_POSITION_STORAGE_KEY,
} from "./reading-control-position"

type ReadingMode = "original" | TranslationMode

interface PendingReadingControlDrag {
  pointerId: number
  captureTarget: HTMLElement
  startClientX: number
  startClientY: number
  startLeft: number
  startTop: number
  width: number
  height: number
  active: boolean
}

interface ReadingControlResizeAnchor {
  right: number
  bottom: number
}

const STATUS_LABEL_KEYS = {
  idle: "popup.readingMode.status.idle",
  scanning: "popup.readingMode.status.scanning",
  translating: "popup.readingMode.status.translating",
  completed: "popup.readingMode.status.completed",
  partial: "popup.readingMode.status.partial",
  error: "popup.readingMode.status.error",
} as const

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d={expanded ? "m7 15 5-5 5 5" : "m7 9 5 5 5-5"}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CloseIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 6 6 18M6 6l12 12"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function ReadingControl({
  onShowOriginal,
  onResumeTranslation,
  onRetryFailed,
}: {
  onShowOriginal: () => void
  onResumeTranslation: () => Promise<void>
  onRetryFailed: () => Promise<number>
}) {
  const [config, setConfig] = useState<Config | null>(null)
  const [state, setState] = useState<TranslationState>({ enabled: false, status: "idle" })
  const [collapsed, setCollapsed] = useState(true)
  const [keepControlInOriginalMode, setKeepControlInOriginalMode] = useState(false)
  const [isRetrying, setIsRetrying] = useState(false)
  const [position, setPosition] = useState<ReadingControlPosition | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const controlRef = useRef<HTMLElement>(null)
  const positionRef = useRef<ReadingControlPosition | null>(null)
  const pendingDragRef = useRef<PendingReadingControlDrag | null>(null)
  const resizeAnchorRef = useRef<ReadingControlResizeAnchor | null>(null)
  const suppressCollapsedClickRef = useRef(false)
  const awaitingResumeConfirmationRef = useRef(false)
  const resumingFromOriginalRef = useRef(false)
  const wasTranslationEnabledRef = useRef(false)

  useEffect(() => {
    let active = true
    void Promise.all([getLocalConfig(), sendMessage("getPageTranslationStateFromContentScript")])
      .then(([nextConfig, nextState]) => {
        if (!active) return
        setConfig(nextConfig)
        if (nextState) setState(nextState)
      })
      .catch(() => {})

    const removeStateListener = onMessage("notifyTranslationStateChanged", (message) => {
      if (!message.data.enabled && awaitingResumeConfirmationRef.current) return
      if (message.data.enabled && awaitingResumeConfirmationRef.current) {
        awaitingResumeConfirmationRef.current = false
        resumingFromOriginalRef.current = false
      }
      setState(message.data)
    })
    const handleConfigChange = (changes: Record<string, Browser.storage.StorageChange>) => {
      if (!("config" in changes)) return
      void getLocalConfig().then((nextConfig) => {
        if (active) setConfig(nextConfig)
      })
    }
    browser.storage.local.onChanged.addListener(handleConfigChange)

    return () => {
      active = false
      removeStateListener()
      browser.storage.local.onChanged.removeListener(handleConfigChange)
    }
  }, [])

  useEffect(() => {
    let active = true
    void storage
      .getItem<ReadingControlPosition>(READING_CONTROL_POSITION_STORAGE_KEY)
      .then((storedPosition) => {
        if (
          !active ||
          !storedPosition ||
          !Number.isFinite(storedPosition.left) ||
          !Number.isFinite(storedPosition.top)
        ) {
          return
        }

        const control = controlRef.current
        const nextPosition = control
          ? clampReadingControlPosition(
              storedPosition,
              {
                width: control.getBoundingClientRect().width,
                height: control.getBoundingClientRect().height,
              },
              { width: window.innerWidth, height: window.innerHeight },
            )
          : storedPosition
        positionRef.current = nextPosition
        setPosition(nextPosition)
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [])

  const clampCurrentPosition = useCallback(() => {
    const control = controlRef.current
    const currentPosition = positionRef.current
    if (!control || !currentPosition) return

    const rect = control.getBoundingClientRect()
    const nextPosition = clampReadingControlPosition(
      currentPosition,
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight },
    )
    positionRef.current = nextPosition
    setPosition(nextPosition)
  }, [])

  useEffect(() => {
    const handleResize = () => clampCurrentPosition()
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [clampCurrentPosition])

  const setCollapsedWithAnchor = useCallback(
    (nextCollapsed: boolean) => {
      if (collapsed === nextCollapsed) return
      const control = controlRef.current
      if (control && positionRef.current) {
        const rect = control.getBoundingClientRect()
        resizeAnchorRef.current = { right: rect.right, bottom: rect.bottom }
      }
      setCollapsed(nextCollapsed)
    },
    [collapsed],
  )

  useLayoutEffect(() => {
    const anchor = resizeAnchorRef.current
    const control = controlRef.current
    if (!anchor || !control || !positionRef.current) return undefined
    const frame = window.requestAnimationFrame(() => {
      resizeAnchorRef.current = null
      const rect = control.getBoundingClientRect()
      const nextPosition = clampReadingControlPosition(
        { left: anchor.right - rect.width, top: anchor.bottom - rect.height },
        { width: rect.width, height: rect.height },
        { width: window.innerWidth, height: window.innerHeight },
      )
      positionRef.current = nextPosition
      setPosition(nextPosition)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [collapsed])

  useEffect(() => {
    const frame = window.requestAnimationFrame(clampCurrentPosition)
    return () => window.cancelAnimationFrame(frame)
  }, [clampCurrentPosition, collapsed, state.enabled])

  // A new translation session always starts compact. Expanding the full panel
  // is an explicit per-session choice, so a later context-menu translation does
  // not inherit an intrusive expanded panel from the previous page/session.
  useEffect(() => {
    if (state.enabled && !wasTranslationEnabledRef.current && !resumingFromOriginalRef.current) {
      setCollapsedWithAnchor(true)
    }
    if (state.enabled && !awaitingResumeConfirmationRef.current) {
      resumingFromOriginalRef.current = false
    }
    wasTranslationEnabledRef.current = state.enabled
  }, [setCollapsedWithAnchor, state.enabled])

  const progress = state.progress
  const successful = progress ? Math.max(0, progress.completed - progress.failed) : 0
  const percentage = progress?.total
    ? Math.min(100, Math.round((successful / progress.total) * 100))
    : state.status === "completed"
      ? 100
      : 0
  const status = state.status ?? (state.enabled ? "completed" : "idle")
  const activeMode: ReadingMode = state.enabled
    ? (config?.translate.mode ?? "bilingual")
    : "original"
  const targetLanguage = config ? getLanguageName(config.language.targetCode) : ""
  const isAlwaysTranslated = useMemo(
    () =>
      config?.translate.page.autoTranslatePatterns.some((pattern) =>
        matchDomainPattern(window.location.href, pattern),
      ) ?? false,
    [config],
  )

  const dragListenersCleanupRef = useRef<(() => void) | null>(null)

  const detachDragListeners = useCallback(() => {
    dragListenersCleanupRef.current?.()
    dragListenersCleanupRef.current = null
  }, [])

  const moveDrag = useCallback((event: PointerEvent) => {
    const pendingDrag = pendingDragRef.current
    if (!pendingDrag || pendingDrag.pointerId !== event.pointerId) {
      return
    }

    if (
      !pendingDrag.active &&
      hasExceededReadingControlDragThreshold(
        { x: pendingDrag.startClientX, y: pendingDrag.startClientY },
        { x: event.clientX, y: event.clientY },
      )
    ) {
      pendingDrag.active = true
      setIsDragging(true)
    }

    if (!pendingDrag.active) return
    event.preventDefault()

    const nextPosition = clampReadingControlPosition(
      {
        left: pendingDrag.startLeft + event.clientX - pendingDrag.startClientX,
        top: pendingDrag.startTop + event.clientY - pendingDrag.startClientY,
      },
      { width: pendingDrag.width, height: pendingDrag.height },
      { width: window.innerWidth, height: window.innerHeight },
    )
    positionRef.current = nextPosition
    setPosition(nextPosition)
  }, [])

  const finishDrag = useCallback(
    (event: PointerEvent, persist: boolean) => {
      const pendingDrag = pendingDragRef.current
      if (!pendingDrag || pendingDrag.pointerId !== event.pointerId) {
        return
      }
      pendingDragRef.current = null
      detachDragListeners()

      if (pendingDrag.captureTarget.hasPointerCapture(pendingDrag.pointerId)) {
        pendingDrag.captureTarget.releasePointerCapture(pendingDrag.pointerId)
      }

      if (!pendingDrag.active) return
      setIsDragging(false)
      suppressCollapsedClickRef.current = true
      window.setTimeout(() => {
        suppressCollapsedClickRef.current = false
      }, 0)

      if (persist && positionRef.current) {
        void storage.setItem(READING_CONTROL_POSITION_STORAGE_KEY, positionRef.current)
      }
    },
    [detachDragListeners],
  )

  const attachDragListeners = useCallback(() => {
    detachDragListeners()
    const handlePointerMove = (event: PointerEvent) => moveDrag(event)
    const handlePointerUp = (event: PointerEvent) => finishDrag(event, true)
    const handlePointerCancel = (event: PointerEvent) => finishDrag(event, false)

    window.addEventListener("pointermove", handlePointerMove, true)
    window.addEventListener("pointerup", handlePointerUp, true)
    window.addEventListener("pointercancel", handlePointerCancel, true)
    dragListenersCleanupRef.current = () => {
      window.removeEventListener("pointermove", handlePointerMove, true)
      window.removeEventListener("pointerup", handlePointerUp, true)
      window.removeEventListener("pointercancel", handlePointerCancel, true)
    }
  }, [detachDragListeners, finishDrag, moveDrag])

  useEffect(() => detachDragListeners, [detachDragListeners])

  const isVisible =
    (state.enabled || keepControlInOriginalMode) &&
    Boolean(config?.translate.readingControl.enabled)

  useEffect(() => {
    if (!isVisible || collapsed) return undefined
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setCollapsedWithAnchor(true)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [collapsed, isVisible, setCollapsedWithAnchor])

  if (!isVisible || !config) {
    return null
  }

  const setMode = async (mode: ReadingMode) => {
    if (mode === activeMode) return
    if (mode === "original") {
      setKeepControlInOriginalMode(true)
      setState({ enabled: false, status: "idle" })
      onShowOriginal()
      return
    }

    const nextConfig: Config = {
      ...config,
      translate: { ...config.translate, mode },
    }
    setConfig(nextConfig)
    resumingFromOriginalRef.current = keepControlInOriginalMode
    awaitingResumeConfirmationRef.current = keepControlInOriginalMode
    setKeepControlInOriginalMode(false)
    setState({
      enabled: true,
      status: "scanning",
      progress: { total: 0, completed: 0, failed: 0, active: 0 },
    })
    try {
      const persisted = await patchLocalConfig({ translate: { mode } })
      setConfig(persisted)
      await onResumeTranslation()
    } catch {
      awaitingResumeConfirmationRef.current = false
      resumingFromOriginalRef.current = false
      setKeepControlInOriginalMode(true)
      setState({ enabled: false, status: "idle" })
    }
  }

  const toggleAlwaysTranslate = async () => {
    const currentPatterns = config.translate.page.autoTranslatePatterns
    const hostname = window.location.hostname
    const autoTranslatePatterns = isAlwaysTranslated
      ? currentPatterns.filter((pattern) => !matchDomainPattern(window.location.href, pattern))
      : [...currentPatterns, hostname]
    const nextConfig: Config = {
      ...config,
      translate: {
        ...config.translate,
        page: { ...config.translate.page, autoTranslatePatterns },
      },
    }
    setConfig(nextConfig)
    const persisted = await patchLocalConfig({
      translate: { page: { autoTranslatePatterns } },
    })
    setConfig(persisted)
  }

  const closeReadingControl = async (event?: ReactMouseEvent<HTMLButtonElement>) => {
    event?.stopPropagation()
    const nextReadingControl = {
      ...config.translate.readingControl,
      enabled: false,
    }
    const nextConfig: Config = {
      ...config,
      translate: {
        ...config.translate,
        readingControl: nextReadingControl,
      },
    }
    setConfig(nextConfig)
    await patchLocalConfig({ translate: { readingControl: nextReadingControl } })
  }

  const retry = async () => {
    if (isRetrying || !progress?.failed) return
    setIsRetrying(true)
    try {
      await onRetryFailed()
    } finally {
      setIsRetrying(false)
    }
  }

  const startDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return
    const targetButton = (event.target as Element).closest("button")
    if (targetButton && targetButton !== event.currentTarget) return

    const control = controlRef.current
    if (!control) return
    const rect = control.getBoundingClientRect()

    pendingDragRef.current = {
      pointerId: event.pointerId,
      captureTarget: event.currentTarget,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startLeft: rect.left,
      startTop: rect.top,
      width: rect.width,
      height: rect.height,
      active: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    attachDragListeners()
  }

  const handleCollapsedClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (suppressCollapsedClickRef.current) {
      suppressCollapsedClickRef.current = false
      event.preventDefault()
      return
    }
    setCollapsedWithAnchor(false)
  }

  const readingControlConfig = resolveReadingControlConfig(config.translate.readingControl)
  const mascotSrc = browser.runtime.getURL("/icon/48.png")
  const statusLabel = state.enabled
    ? i18n.t(STATUS_LABEL_KEYS[status])
    : i18n.t("popup.readingMode.original")
  const modeOptions: Array<{ value: ReadingMode; label: string }> = [
    { value: "original", label: i18n.t("popup.readingMode.original") },
    { value: "bilingual", label: i18n.t("popup.readingMode.bilingual") },
    { value: "translationOnly", label: i18n.t("popup.readingMode.translationOnly") },
  ]
  const activeModeIndex = Math.max(
    0,
    modeOptions.findIndex((option) => option.value === activeMode),
  )
  const controlStyle: CSSProperties = {
    ...(position
      ? {
          left: `${position.left}px`,
          top: `${position.top}px`,
          right: "auto",
          bottom: "auto",
        }
      : {}),
    opacity: readingControlConfig.opacity / 100,
  }

  return (
    <aside
      ref={controlRef}
      className="wang-reading-control notranslate"
      data-collapsed={collapsed}
      data-dragging={isDragging}
      data-mode={activeMode}
      data-status={status}
      data-size={readingControlConfig.size}
      data-icon-style={readingControlConfig.iconStyle}
      style={controlStyle}
      aria-label={i18n.t("popup.readingMode.title")}
    >
      {collapsed ? (
        <div className="wang-reading-control__collapsed-shell">
          <button
            type="button"
            className="wang-reading-control__collapsed-button"
            onClick={handleCollapsedClick}
            onPointerDown={startDrag}
            aria-label={i18n.t("translationHub.expandCard")}
            title={i18n.t("popup.readingMode.dragControl")}
          >
            <span className="wang-reading-control__brand" aria-hidden="true">
              <ReadingControlEmblem
                style={readingControlConfig.iconStyle}
                mascotSrc={mascotSrc}
              />
            </span>
          </button>
          <button
            type="button"
            className="wang-reading-control__collapsed-close"
            onClick={(event) => void closeReadingControl(event)}
            aria-label={i18n.t("options.translation.translationStyle.readingControl")}
            title={i18n.t("options.translation.translationStyle.readingControlDescription")}
          >
            <CloseIcon size={10} />
          </button>
        </div>
      ) : (
        <>
          <header
            className="wang-reading-control__header"
            onPointerDown={startDrag}
            title={i18n.t("popup.readingMode.dragControl")}
          >
            <span className="wang-reading-control__brand" aria-hidden="true">
              <ReadingControlEmblem style={readingControlConfig.iconStyle} mascotSrc={mascotSrc} />
            </span>
            <div className="wang-reading-control__status">
              <div className="wang-reading-control__status-line">
                <span className="wang-reading-control__pulse" aria-hidden="true" />
                <strong>{statusLabel}</strong>
                {state.enabled ? (
                  <span className="wang-reading-control__percent">
                    {percentage.toString().padStart(2, "0")}%
                  </span>
                ) : null}
              </div>
              <span className="wang-reading-control__subtitle">
                {progress?.total
                  ? i18n.t("popup.readingMode.progress", [successful, progress.total])
                  : targetLanguage}
              </span>
            </div>
            <div className="wang-reading-control__header-actions">
              <button
                type="button"
                className="wang-reading-control__icon-button"
                onClick={() => setCollapsedWithAnchor(true)}
                aria-label={i18n.t("translationHub.collapseCard")}
                title={i18n.t("translationHub.collapseCard")}
              >
                <ChevronIcon expanded />
              </button>
              <button
                type="button"
                className="wang-reading-control__icon-button wang-reading-control__icon-button--close"
                onClick={(event) => void closeReadingControl(event)}
                aria-label={i18n.t("options.translation.translationStyle.readingControl")}
                title={i18n.t("options.translation.translationStyle.readingControlDescription")}
              >
                <CloseIcon size={14} />
              </button>
            </div>
          </header>
          {state.enabled ? (
            <div className="wang-reading-control__progress" aria-hidden="true">
              <span style={{ width: `${percentage}%` }} />
            </div>
          ) : null}
          <div className="wang-reading-control__body">
            <div className="wang-reading-control__modes" role="group">
              <span
                className="wang-reading-control__mode-indicator"
                aria-hidden="true"
                style={{ transform: `translateX(${activeModeIndex * 100}%)` }}
              />
              {modeOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className="wang-reading-control__mode"
                  aria-pressed={option.value === activeMode}
                  onClick={() => void setMode(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="wang-reading-control__meta">
              <span className="wang-reading-control__count">{targetLanguage}</span>
              {progress?.failed ? (
                <button
                  type="button"
                  className="wang-reading-control__action"
                  disabled={isRetrying}
                  onClick={() => void retry()}
                >
                  {i18n.t(isRetrying ? "translationError.retrying" : "translationError.retryAll")}
                </button>
              ) : (
                <button
                  type="button"
                  className="wang-reading-control__action"
                  aria-pressed={isAlwaysTranslated}
                  onClick={() => void toggleAlwaysTranslate()}
                >
                  {i18n.t(
                    isAlwaysTranslated
                      ? "contextMenu.stopAlwaysTranslateSite"
                      : "contextMenu.alwaysTranslateSite",
                  )}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </aside>
  )
}
