import { mkdir, rm } from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "layout-regression")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(profileRoot, `layout-${Date.now()}`)

const routes = [
  "",
  "page-translation",
  "selection-toolbar",
  "input-translation",
  "api-providers",
  "preference",
  "shortcuts",
]
const themes = ["light", "dark"]
const viewports = [
  { width: 1280, height: 800 },
  { width: 1440, height: 1000 },
  { width: 1920, height: 1080 },
]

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
    viewport: viewports[0],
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
  const issues = []
  const checks = []

  for (const theme of themes) {
    await page.goto(`chrome-extension://${extensionId}/options.html#/`, {
      waitUntil: "domcontentloaded",
    })
    await page.evaluate((nextTheme) => chrome.storage.local.set({ theme: nextTheme }), theme)

    for (const viewport of viewports) {
      await page.setViewportSize(viewport)

      for (const route of routes) {
        await page.goto(`chrome-extension://${extensionId}/options.html#/${route}`, {
          waitUntil: "domcontentloaded",
        })
        await page.locator("h1").first().waitFor({ state: "visible" })
        await page.waitForFunction(
          (expectedTheme) => document.documentElement.classList.contains(expectedTheme),
          theme,
        )

        const result = await page.evaluate((expectedTheme) => {
          const root = document.documentElement
          const viewportWidth = window.innerWidth
          const viewportHeight = window.innerHeight
          const selector = [
            ".options-root button",
            ".options-root input",
            ".options-root textarea",
            '.options-root [role="combobox"]',
            '.options-root [data-slot="switch"]',
          ].join(",")
          const visible = (element) => {
            const style = getComputedStyle(element)
            const rect = element.getBoundingClientRect()
            return (
              style.display !== "none" &&
              style.visibility !== "hidden" &&
              Number(style.opacity) > 0 &&
              rect.width > 2 &&
              rect.height > 2
            )
          }
          const clippedControls = Array.from(document.querySelectorAll(selector))
            .filter(visible)
            .map((element) => {
              const rect = element.getBoundingClientRect()
              const section = element.closest(".options-section")?.getBoundingClientRect()
              return {
                tag: element.tagName.toLowerCase(),
                text: element.getAttribute("aria-label") || element.textContent?.trim().slice(0, 50),
                rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
                outsideViewport: rect.left < -1 || rect.right > viewportWidth + 1,
                outsideSection:
                  section !== null &&
                  section !== undefined &&
                  (rect.left < section.left - 1 || rect.right > section.right + 1),
              }
            })
            .filter((item) => item.outsideViewport || item.outsideSection)

          const largeDarkBlocks =
            expectedTheme === "light"
              ? Array.from(document.querySelectorAll(".options-root *"))
                  .filter(visible)
                  .map((element) => {
                    const rect = element.getBoundingClientRect()
                    const backgroundColor = getComputedStyle(element).backgroundColor
                    const color = backgroundColor.startsWith("rgb")
                      ? backgroundColor.match(/[\d.]+/g)?.map(Number)
                      : undefined
                    const areaRatio =
                      (Math.min(rect.width, viewportWidth) * Math.min(rect.height, viewportHeight)) /
                      (viewportWidth * viewportHeight)
                    const alpha = color?.length === 4 ? color[3] : 1
                    const luminance =
                      color && alpha > 0.8
                        ? (color[0] * 299 + color[1] * 587 + color[2] * 114) / 1000
                        : 255
                    return { element, areaRatio, luminance }
                  })
                  .filter(({ areaRatio, luminance }) => areaRatio > 0.12 && luminance < 38)
                  .map(({ element, areaRatio, luminance }) => ({
                    tag: element.tagName.toLowerCase(),
                    className: typeof element.className === "string" ? element.className.slice(0, 100) : "",
                    areaRatio,
                    luminance,
                  }))
              : []

          return {
            themeApplied: root.classList.contains(expectedTheme),
            documentOverflow: root.scrollWidth - root.clientWidth,
            clippedControls,
            largeDarkBlocks,
          }
        }, theme)

        const id = `${theme}:${viewport.width}x${viewport.height}:${route || "home"}`
        checks.push({ id, ...result })
        if (
          !result.themeApplied ||
          result.documentOverflow > 1 ||
          result.clippedControls.length > 0 ||
          result.largeDarkBlocks.length > 0
        ) {
          issues.push({ id, ...result })
        }

        if (viewport.width === 1440) {
          await page.screenshot({
            path: path.join(artifactDirectory, `${theme}-${route || "home"}.png`),
            fullPage: true,
          })
        }
      }
    }
  }

  process.stdout.write(
    `${JSON.stringify({ extensionId, checkCount: checks.length, issueCount: issues.length, issues }, null, 2)}\n`,
  )
  if (issues.length > 0) process.exitCode = 1
} finally {
  await context?.close()
  await rm(profileDirectory, { recursive: true, force: true })
}
