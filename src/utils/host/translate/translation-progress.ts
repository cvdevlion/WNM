import type { TranslationErrorInfo, TranslationState } from "@/types/translation-state"

type Progress = NonNullable<TranslationState["progress"]>
type Reporter = (
  state: Pick<TranslationState, "status" | "progress" | "error" | "updatedAt">,
) => void
type Outcome = "success" | "failed" | "cancelled"

const REPORT_INTERVAL_MS = 120
let reporter: Reporter | null = null
let progress: Progress = { total: 0, completed: 0, failed: 0, active: 0 }
let status: NonNullable<TranslationState["status"]> = "idle"
let lastError: TranslationErrorInfo | undefined
let reportTimer: ReturnType<typeof setTimeout> | null = null
const activeUnits = new Map<symbol, { retry: boolean }>()
let retryCredits = 0

function snapshot() {
  return {
    status,
    progress: { ...progress },
    error: lastError,
    updatedAt: Date.now(),
  } as const
}

function flush() {
  if (reportTimer) clearTimeout(reportTimer)
  reportTimer = null
  reporter?.(snapshot())
}

function scheduleReport(immediate = false) {
  if (immediate) {
    flush()
    return
  }
  if (reportTimer) return
  reportTimer = setTimeout(flush, REPORT_INTERVAL_MS)
}

export function beginPageTranslationProgress(nextReporter: Reporter) {
  if (reportTimer) clearTimeout(reportTimer)
  reportTimer = null
  reporter = nextReporter
  progress = { total: 0, completed: 0, failed: 0, active: 0 }
  activeUnits.clear()
  retryCredits = 0
  status = "scanning"
  lastError = undefined
  scheduleReport(true)
}

export function beginTranslationUnit(): symbol | null {
  if (!reporter) return null
  const token = Symbol("translation-unit")
  const retry = retryCredits > 0
  if (retry) retryCredits -= 1
  activeUnits.set(token, { retry })
  progress = {
    ...progress,
    total: progress.total + (retry ? 0 : 1),
    active: progress.active + 1,
  }
  status = "translating"
  scheduleReport()
  return token
}

export function finishTranslationUnit(
  token: symbol | null,
  outcome: Outcome,
  error?: TranslationErrorInfo,
) {
  if (!token) return
  const unit = activeUnits.get(token)
  if (!unit) return
  activeUnits.delete(token)
  progress = {
    ...progress,
    completed: progress.completed + (outcome === "cancelled" || unit.retry ? 0 : 1),
    failed: progress.failed + (outcome === "failed" ? 1 : 0),
    active: Math.max(0, progress.active - 1),
  }
  if (outcome === "failed" && error) lastError = error
  if (progress.active === 0) {
    status = progress.failed > 0 ? "partial" : "completed"
  }
  scheduleReport(progress.active === 0)
}

export function resolveFailedTranslationUnit() {
  if (!reporter || progress.failed === 0) return
  progress = { ...progress, failed: progress.failed - 1 }
  retryCredits += 1
  if (progress.failed === 0) lastError = undefined
  status = "translating"
  scheduleReport(true)
}

export function discardFailedTranslationUnit() {
  if (!reporter || progress.failed === 0) return
  progress = {
    ...progress,
    total: Math.max(0, progress.total - 1),
    completed: Math.max(0, progress.completed - 1),
    failed: progress.failed - 1,
  }
  if (progress.failed === 0) lastError = undefined
  status = progress.active > 0 ? "translating" : progress.failed > 0 ? "partial" : "completed"
  scheduleReport(true)
}

export function markPageTranslationScanComplete() {
  if (!reporter || progress.total > 0) return
  status = "completed"
  scheduleReport(true)
}

export function endPageTranslationProgress() {
  if (reportTimer) clearTimeout(reportTimer)
  reportTimer = null
  reporter = null
  activeUnits.clear()
  retryCredits = 0
  progress = { total: 0, completed: 0, failed: 0, active: 0 }
  status = "idle"
  lastError = undefined
}
