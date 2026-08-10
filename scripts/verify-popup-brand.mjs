import { mkdir, rm } from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "popup-brand")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(
  profileRoot,
  `popup-brand-profile-${new Date().toISOString().replaceAll(/[:.]/g, "-")}`,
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
    viewport: { width: 430, height: 900 },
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
  await page.setViewportSize({ width: 430, height: 900 })

  const openPopup = async () => {
    await page.goto(`chrome-extension://${extensionId}/popup.html`, {
      waitUntil: "domcontentloaded",
    })
    await page.locator(".popup-shell").waitFor({ state: "visible" })
    await page.waitForTimeout(450)
  }

  const inspectLayout = async () =>
    page.evaluate(() => {
      const shell = document.querySelector(".popup-shell")
      const header = document.querySelector(".popup-header")
      const consoleElement = document.querySelector(".translation-console")
      if (!(shell instanceof HTMLElement) || !(header instanceof HTMLElement)) {
        throw new Error("Popup brand landmarks are missing")
      }

      const interactiveElements = [...shell.querySelectorAll("button, select, summary, a")]
      const shellRect = shell.getBoundingClientRect()
      const clippedControls = interactiveElements
        .filter((element) => {
          const rect = element.getBoundingClientRect()
          return rect.left < shellRect.left - 1 || rect.right > shellRect.right + 1
        })
        .map((element) => element.getAttribute("aria-label") ?? element.textContent?.trim())

      return {
        theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
        width: shell.clientWidth,
        scrollWidth: shell.scrollWidth,
        height: shell.scrollHeight,
        clippedControls,
        headerBackground: getComputedStyle(header).backgroundColor,
        consoleBackground:
          consoleElement instanceof HTMLElement
            ? getComputedStyle(consoleElement).backgroundColor
            : null,
      }
    })

  await page.goto(`chrome-extension://${extensionId}/popup.html`, {
    waitUntil: "domcontentloaded",
  })
  await page.evaluate(async () => chrome.storage.local.set({ theme: "light" }))
  await openPopup()
  const lightLayout = await inspectLayout()
  const lightScreenshot = path.join(artifactDirectory, "popup-light.png")
  await page.locator(".popup-shell").screenshot({ path: lightScreenshot })

  await page.evaluate(async () => chrome.storage.local.set({ theme: "dark" }))
  await page.reload({ waitUntil: "domcontentloaded" })
  await page.locator(".popup-shell").waitFor({ state: "visible" })
  await page.waitForTimeout(450)
  const darkLayout = await inspectLayout()
  const darkScreenshot = path.join(artifactDirectory, "popup-dark.png")
  await page.locator(".popup-shell").screenshot({ path: darkScreenshot })

  for (const layout of [lightLayout, darkLayout]) {
    if (layout.scrollWidth > layout.width || layout.clippedControls.length > 0) {
      throw new Error(`Popup overflow detected: ${JSON.stringify(layout)}`)
    }
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        browser: context.browser()?.version(),
        extensionId,
        lightLayout,
        darkLayout,
        screenshots: [lightScreenshot, darkScreenshot],
      },
      null,
      2,
    )}\n`,
  )
} finally {
  await context?.close()
  await rm(profileDirectory, { recursive: true, force: true })
}
