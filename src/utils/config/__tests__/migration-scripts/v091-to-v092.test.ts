import { describe, expect, it } from "vitest"
import { migrate } from "../../migration-scripts/v091-to-v092"

describe("v091-to-v092 migration", () => {
  it("reverses only the legacy input-translation default", () => {
    const config = {
      inputTranslation: {
        enabled: true,
        providerId: "google-translate-default",
        fromLang: "targetCode",
        toLang: "sourceCode",
        enableCycle: false,
        timeThreshold: 300,
      },
    }

    expect(migrate(config)).toEqual({
      inputTranslation: {
        ...config.inputTranslation,
        fromLang: "sourceCode",
        toLang: "targetCode",
        timeThreshold: 500,
      },
    })
  })

  it("preserves explicit and cyclic language directions", () => {
    const explicit = {
      inputTranslation: {
        fromLang: "eng",
        toLang: "jpn",
        enableCycle: false,
      },
    }
    const cyclic = {
      inputTranslation: {
        fromLang: "targetCode",
        toLang: "sourceCode",
        enableCycle: true,
      },
    }

    expect(migrate(explicit)).toBe(explicit)
    expect(migrate(cyclic)).toBe(cyclic)
  })
})
