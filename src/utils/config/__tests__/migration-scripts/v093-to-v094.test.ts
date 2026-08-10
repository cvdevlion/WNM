import { describe, expect, it } from "vitest"
import { migrate } from "../../migration-scripts/v093-to-v094"

describe("v093-to-v094 migration", () => {
  it("adds the page-inherited Chinese translation font defaults", () => {
    expect(
      migrate({
        translate: {
          mode: "bilingual",
          translationNodeStyle: { color: "#176e69" },
        },
      }),
    ).toEqual({
      translate: {
        mode: "bilingual",
        translationNodeStyle: {
          color: "#176e69",
          fontFamily: "inherit",
        },
      },
    })
  })

  it("preserves an existing font selection when the migration is run again", () => {
    const config = {
      translate: {
        translationNodeStyle: {
          fontFamily: "serif",
        },
      },
    }

    expect(migrate(config)).toEqual(config)
  })

  it("falls back from the removed custom font option and discards its value", () => {
    expect(
      migrate({
        translate: {
          translationNodeStyle: {
            color: "#176e69",
            fontFamily: "custom",
            customFontFamily: '"LXGW WenKai", serif',
          },
        },
      }),
    ).toEqual({
      translate: {
        translationNodeStyle: {
          color: "#176e69",
          fontFamily: "inherit",
        },
      },
    })
  })
})
