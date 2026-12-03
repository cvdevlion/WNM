import { mkdir, rm } from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "theme-presets")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(profileRoot, `theme-presets-${Date.now()}`)
const presets = ["paper", "moon", "mono", "dawn"]
const modes = ["light", "dark"]

if (!profileDirectory.startsWith(`${profileRoot}${path.sep}`)) {
  throw new Error("Refusing to use a profile outside the project temp directory")
}

await mkdir(artifactDirectory, { recursive: true })
await mkdir(profileDirectory, { recursive: true })

let context
try {
  context = await chromium.launchPersistentContext(profileDirectory, {
    executablePath: edgePath,
    headless: false,
    viewport: { width: 1440, height: 1000 },
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-features=msEdgeSidebarV2",
    ],
  })

  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 20_000 }))
  const extensionId = new URL(worker.url()).host
  const page = context.pages()[0] ?? (await context.newPage())
  const checks = []

  for (const mode of modes) {
    for (const preset of presets) {
      await page.goto(`chrome-extension://${extensionId}/options.html#/preference`, {
        waitUntil: "domcontentloaded",
      })
      await page.evaluate(
        ({ nextMode, nextPreset }) =>
          chrome.storage.local.set({ theme: nextMode, themePreset: nextPreset }),
        { nextMode: mode, nextPreset: preset },
      )
      await page.reload({ waitUntil: "domcontentloaded" })
      await page.locator("h1").first().waitFor({ state: "visible" })
      await page.waitForFunction(
        ({ expectedMode, expectedPreset }) =>
          document.documentElement.classList.contains(expectedMode) &&
          document.documentElement.dataset.wangTheme === expectedPreset,
        { expectedMode: mode, expectedPreset: preset },
      )

      const evidence = await page.evaluate(() => {
        const root = document.documentElement
        const options = document.querySelector(".options-root")
        const sidebar = document.querySelector(
          '.wang-options-sidebar [data-slot="sidebar-inner"]',
        )
        const rootStyle = getComputedStyle(root)
        const style = options ? getComputedStyle(options) : null
        const sidebarStyle = sidebar ? getComputedStyle(sidebar) : null
        return {
          mode: root.classList.contains("dark") ? "dark" : "light",
          preset: root.dataset.wangTheme,
          canvas: style?.getPropertyValue("--options-canvas").trim(),
          paper: style?.getPropertyValue("--options-paper").trim(),
          ink: style?.getPropertyValue("--options-ink").trim(),
          navigation: rootStyle.getPropertyValue("--wang-nav").trim(),
          sidebarBackground: sidebarStyle?.backgroundColor,
          overflow: root.scrollWidth - root.clientWidth,
          selectedPresetCount: document.querySelectorAll('.theme-preset-card[aria-checked="true"]')
            .length,
        }
      })
      checks.push(evidence)
      await page.screenshot({
        path: path.join(artifactDirectory, `${mode}-${preset}.png`),
        fullPage: true,
      })
    }
  }

  await page.goto(`chrome-extension://${extensionId}/options.html#/page-translation`, {
    waitUntil: "domcontentloaded",
  })
  await page.locator("h1").first().waitFor({ state: "visible" })
  const blackSwatch = page.locator('[data-translation-color="#000000"]')
  await blackSwatch.click()
  await page.waitForFunction(
    () =>
      document.querySelector('[data-translation-color="#000000"]')?.getAttribute("aria-checked") ===
      "true",
  )
  const blackEvidence = await page.evaluate(() => {
    const preview = document.querySelector(".read-frog-translated-block-content")
    const button = document.querySelector('[data-translation-color="#000000"]')
    return {
      selected: button?.getAttribute("aria-checked"),
      previewColor: preview ? getComputedStyle(preview).color : null,
    }
  })
  await page.screenshot({
    path: path.join(artifactDirectory, "translation-black.png"),
    fullPage: true,
  })

  const issues = checks.filter(
    (check) =>
      !check.preset ||
      check.overflow > 1 ||
      check.selectedPresetCount !== 1 ||
      !check.canvas ||
      !check.paper ||
      !check.ink ||
      !check.navigation ||
      !check.sidebarBackground,
  )
  const darkNavigationColors = new Set(
    checks.filter((check) => check.mode === "dark").map((check) => check.navigation),
  )
  if (darkNavigationColors.size !== presets.length) {
    issues.push({ darkNavigationColors: [...darkNavigationColors] })
  }
  const darkSidebarColors = new Set(
    checks.filter((check) => check.mode === "dark").map((check) => check.sidebarBackground),
  )
  if (darkSidebarColors.size !== presets.length) {
    issues.push({ darkSidebarColors: [...darkSidebarColors] })
  }
  if (blackEvidence.selected !== "true" || blackEvidence.previewColor !== "rgb(0, 0, 0)") {
    issues.push({ blackEvidence })
  }

  process.stdout.write(
    `${JSON.stringify({ extensionId, checkCount: checks.length + 1, issueCount: issues.length, checks, blackEvidence, issues }, null, 2)}\n`,
  )
  if (issues.length > 0) process.exitCode = 1
} finally {
  await context?.close()
  await rm(profileDirectory, { recursive: true, force: true })
}
