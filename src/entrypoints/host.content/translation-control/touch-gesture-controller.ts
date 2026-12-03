const MAX_DURATION_MS = 500
const MOVE_THRESHOLD_SQ = 30 * 30

/**
 * Registers the mobile four-finger tap gesture that toggles page translation.
 * Returns a cleanup callback removing all touch listeners.
 */
export function registerFourFingerTouchTrigger(onToggle: () => void): () => void {
  let startTime = 0
  let startTouches: TouchList | null = null

  const reset = () => {
    startTime = 0
    startTouches = null
  }

  const onStart = (e: TouchEvent) => {
    if (e.touches.length === 4) {
      startTime = performance.now()
      startTouches = e.touches
    } else {
      reset()
    }
  }

  const onMove = (e: TouchEvent) => {
    if (!startTouches) return
    if (e.touches.length !== 4) return reset()

    for (let i = 0; i < 4; i++) {
      const dx = e.touches[i]!.clientX - startTouches[i]!.clientX
      const dy = e.touches[i]!.clientY - startTouches[i]!.clientY
      if (dx * dx + dy * dy > MOVE_THRESHOLD_SQ) return reset()
    }
  }

  const onEnd = () => {
    if (!startTouches) return
    if (performance.now() - startTime < MAX_DURATION_MS) {
      onToggle()
    }
    reset()
  }

  document.addEventListener("touchstart", onStart, { passive: true })
  document.addEventListener("touchmove", onMove, { passive: true })
  document.addEventListener("touchend", onEnd, { passive: true })
  document.addEventListener("touchcancel", reset, { passive: true })

  return () => {
    document.removeEventListener("touchstart", onStart)
    document.removeEventListener("touchmove", onMove)
    document.removeEventListener("touchend", onEnd)
    document.removeEventListener("touchcancel", reset)
  }
}
