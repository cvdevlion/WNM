import { mkdir, rm } from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "phase-6")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(
  profileRoot,
  `phase-6-ui-profile-${new Date().toISOString().replaceAll(/[:.]/g, "-")}`,
)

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
  const optionsPage = context.pages()[0] ?? (await context.newPage())
  const optionsUrl = `chrome-extension://${extensionId}/options.html#/`

  await optionsPage.goto(optionsUrl, { waitUntil: "domcontentloaded" })
  await optionsPage.locator(".options-home-hero").waitFor({ state: "visible" })

  const optionsTheme = await optionsPage.evaluate(() => {
    const root = document.querySelector(".options-root")
    const hero = document.querySelector(".options-home-hero")
    if (!(root instanceof HTMLElement) || !(hero instanceof HTMLElement)) {
      throw new Error("Options theme landmarks are missing")
    }

    const rootStyle = getComputedStyle(root)
    const heroStyle = getComputedStyle(hero)
    return {
      canvas: rootStyle.backgroundColor,
      ink: rootStyle.getPropertyValue("--options-ink").trim(),
      signal: rootStyle.getPropertyValue("--options-orange").trim(),
      heroBackground: heroStyle.backgroundImage,
      heroRadius: heroStyle.borderRadius,
    }
  })

  const optionsScreenshot = path.join(artifactDirectory, "options-theme-v2.png")
  await optionsPage.screenshot({ path: optionsScreenshot, fullPage: true })

  const contentPage = await context.newPage()
  await contentPage.goto("https://example.com", { waitUntil: "domcontentloaded" })
  await contentPage.bringToFront()

  const contentTabId = await optionsPage.evaluate(async () => {
    const tab = (await chrome.tabs.query({ url: "https://example.com/*" }))[0]
    if (!tab?.id) throw new Error("Could not resolve the content tab")

    await chrome.storage.session.set({
      [`translationState.${tab.id}`]: {
        enabled: true,
        status: "translating",
        progress: { total: 38, completed: 12, failed: 0, active: 4 },
        updatedAt: Date.now(),
      },
    })

    return tab.id
  })

  const popupPage = await context.newPage()
  await popupPage.setViewportSize({ width: 430, height: 820 })
  await popupPage.goto(`chrome-extension://${extensionId}/popup.html`, {
    waitUntil: "domcontentloaded",
  })
  await popupPage.locator(".translation-console").waitFor({ state: "visible" })
  await popupPage.locator('.translation-console[data-status="translating"]').waitFor({
    state: "visible",
  })

  const popupTheme = await popupPage.evaluate(() => {
    const shell = document.querySelector(".popup-shell")
    const consoleElement = document.querySelector(".translation-console")
    const progress = document.querySelector(".translation-progress-track > span")
    if (
      !(shell instanceof HTMLElement) ||
      !(consoleElement instanceof HTMLElement) ||
      !(progress instanceof HTMLElement)
    ) {
      throw new Error("Popup theme landmarks are missing")
    }

    const shellStyle = getComputedStyle(shell)
    return {
      status: consoleElement.dataset.status,
      progressLabel: document.querySelector(".translation-console-number")?.textContent?.trim(),
      progressWidth: progress.style.width,
      signal: shellStyle.getPropertyValue("--popup-accent").trim(),
      secondary: shellStyle.getPropertyValue("--popup-teal").trim(),
    }
  })

  const popupScreenshot = path.join(artifactDirectory, "popup-progress-v2.png")
  await popupPage.screenshot({ path: popupScreenshot, fullPage: true })

  process.stdout.write(
    `${JSON.stringify(
      {
        browser: context.browser()?.version(),
        extensionId,
        serviceWorker: worker.url(),
        contentTabId,
        optionsTheme,
        popupTheme,
        screenshots: [optionsScreenshot, popupScreenshot],
      },
      null,
      2,
    )}\n`,
  )
} finally {
  await context?.close()
  await rm(profileDirectory, { recursive: true, force: true })
}
