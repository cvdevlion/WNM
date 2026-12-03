import { describe, expect, it } from "vitest"
import { migrate } from "../../migration-scripts/v094-to-v095"
import { testSeries as v094Series } from "../example/v094"
import { testSeries as v095Series } from "../example/v095"

describe("config migration v094 to v095", () => {
  it("strips removed Read Frog branches from every v094 fixture series", () => {
    for (const [seriesId, seriesData] of Object.entries(v094Series)) {
      const migrated = migrate(seriesData.config)
      expect(migrated).toEqual(v095Series[seriesId]?.config)
      expect(migrated).not.toHaveProperty("tts")
      expect(migrated).not.toHaveProperty("videoSubtitles")
      expect(migrated).not.toHaveProperty("floatingButton")
      expect(migrated).not.toHaveProperty("sideContent")
      expect(migrated).not.toHaveProperty("betaExperience")
      expect(migrated.language).not.toHaveProperty("level")
      expect(migrated.selectionToolbar).not.toHaveProperty("builtInActions")
      expect(migrated.selectionToolbar).not.toHaveProperty("customActions")
      expect(migrated.selectionToolbar).not.toHaveProperty("saveSuggestion")
      expect(migrated.selectionToolbar.features).not.toHaveProperty("speak")
    }
  })

  it("is idempotent when re-applied to v095 config", () => {
    for (const seriesData of Object.values(v095Series)) {
      expect(migrate(seriesData.config)).toEqual(seriesData.config)
    }
  })
})
