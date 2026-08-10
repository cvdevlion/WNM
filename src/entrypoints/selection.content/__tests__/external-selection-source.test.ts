// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import { setupExternalSelectionSource } from "../external-selection-source"

describe("setupExternalSelectionSource", () => {
  it("keeps the upstream ebook bridge disabled", () => {
    expect(setupExternalSelectionSource()).toBeNull()
  })
})
