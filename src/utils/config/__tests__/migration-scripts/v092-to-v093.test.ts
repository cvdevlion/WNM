import { describe, expect, it } from "vitest"
import { migrate } from "../../migration-scripts/v092-to-v093"

describe("v092-to-v093 migration", () => {
  it("adds the readable translation colour and visible reading control defaults", () => {
    expect(
      migrate({
        translate: {
          mode: "bilingual",
          translationNodeStyle: { preset: "textColor", isCustom: false, customCSS: null },
        },
      }),
    ).toEqual({
      translate: {
        mode: "bilingual",
        translationNodeStyle: {
          preset: "textColor",
          isCustom: false,
          customCSS: null,
          color: "#176e69",
        },
        readingControl: { enabled: true },
      },
    })
  })

  it("preserves settings when the migration is run again", () => {
    const config = {
      translate: {
        translationNodeStyle: { color: "#b84c35" },
        readingControl: { enabled: false },
      },
    }

    expect(migrate(config)).toEqual(config)
  })
})
