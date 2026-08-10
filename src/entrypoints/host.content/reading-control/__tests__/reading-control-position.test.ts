import { describe, expect, it } from "vitest"
import {
  clampReadingControlPosition,
  hasExceededReadingControlDragThreshold,
} from "../reading-control-position"

describe("reading control position", () => {
  it("keeps the control inside the visible viewport", () => {
    expect(
      clampReadingControlPosition(
        { left: 900, top: -40 },
        { width: 316, height: 180 },
        { width: 1024, height: 768 },
      ),
    ).toEqual({ left: 696, top: 12 })
  })

  it("handles viewports smaller than the control", () => {
    expect(
      clampReadingControlPosition(
        { left: 120, top: 100 },
        { width: 316, height: 180 },
        { width: 280, height: 160 },
      ),
    ).toEqual({ left: 12, top: 12 })
  })

  it("distinguishes a click from a deliberate drag", () => {
    expect(hasExceededReadingControlDragThreshold({ x: 20, y: 20 }, { x: 24, y: 23 })).toBe(false)
    expect(hasExceededReadingControlDragThreshold({ x: 20, y: 20 }, { x: 26, y: 20 })).toBe(true)
  })
})
