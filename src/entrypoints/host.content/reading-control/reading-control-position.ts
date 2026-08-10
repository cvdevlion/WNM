export const READING_CONTROL_EDGE_GAP = 12
export const READING_CONTROL_DRAG_THRESHOLD = 6
export const READING_CONTROL_POSITION_STORAGE_KEY = "local:readingControlPosition"

export interface ReadingControlPosition {
  left: number
  top: number
}

interface ReadingControlSize {
  width: number
  height: number
}

interface ReadingControlViewport {
  width: number
  height: number
}

export function clampReadingControlPosition(
  position: ReadingControlPosition,
  control: ReadingControlSize,
  viewport: ReadingControlViewport,
  edgeGap = READING_CONTROL_EDGE_GAP,
): ReadingControlPosition {
  const maxLeft = Math.max(edgeGap, viewport.width - control.width - edgeGap)
  const maxTop = Math.max(edgeGap, viewport.height - control.height - edgeGap)

  return {
    left: Math.min(Math.max(edgeGap, position.left), maxLeft),
    top: Math.min(Math.max(edgeGap, position.top), maxTop),
  }
}

export function hasExceededReadingControlDragThreshold(
  start: { x: number; y: number },
  current: { x: number; y: number },
  threshold = READING_CONTROL_DRAG_THRESHOLD,
): boolean {
  return Math.hypot(current.x - start.x, current.y - start.y) >= threshold
}
