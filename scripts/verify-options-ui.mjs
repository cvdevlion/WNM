import { mkdir, rm } from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "phase-3")
const label = process.argv[2] ?? "after"
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(
  profileRoot,
  `options-profile-${new Date().toISOString().replaceAll(/[:.]/g, "-")}`,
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
  const page = context.pages()[0] ?? (await context.newPage())
  const optionsUrl = `chrome-extension://${extensionId}/options.html#/`

  await page.goto(optionsUrl, { waitUntil: "domcontentloaded" })
  await page.locator("h1").first().waitFor({ state: "visible" })
  await page.screenshot({
    path: path.join(artifactDirectory, `${label}-home.png`),
    fullPage: true,
  })

  const sidebarLinks = await page.locator('a[href^="#/"]').allTextContents()
  const initialHeading = await page.locator("h1").first().textContent()
  const mainLandmarkCount = await page.locator("main#settings-main").count()
  const skipLink = page.getByRole("link", { name: "跳到主要内容" })
  await skipLink.focus()
  const skipLinkCheck = {
    href: await skipLink.getAttribute("href"),
    visibleWhenFocused: await skipLink.isVisible(),
  }
  const settingsSearch = page.getByRole("button", { name: "搜索设置…" })
  await settingsSearch.click()
  const searchDialogOpened = await page.getByRole("dialog").isVisible()
  await page.keyboard.press("Escape")
  await page.getByRole("dialog").waitFor({ state: "hidden" })

  await page.goto(`chrome-extension://${extensionId}/options.html#/api-providers`)
  await page.locator("h1").first().waitFor({ state: "visible" })
  await page.screenshot({
    path: path.join(artifactDirectory, `${label}-providers.png`),
    fullPage: true,
  })

  await page.goto(`chrome-extension://${extensionId}/options.html#/selection-toolbar`)
  await page.locator("h1").first().waitFor({ state: "visible" })
  const selectionHeading = (await page.locator("h1").first().textContent())?.trim()
  await page.screenshot({
    path: path.join(artifactDirectory, `${label}-selection-toolbar.png`),
    fullPage: true,
  })

  await page.goto(`chrome-extension://${extensionId}/options.html#/input-translation`)
  await page.locator("h1").first().waitFor({ state: "visible" })
  const inputHeading = (await page.locator("h1").first().textContent())?.trim()
  await page.screenshot({
    path: path.join(artifactDirectory, `${label}-input-translation.png`),
    fullPage: true,
  })

  await page.goto(`chrome-extension://${extensionId}/options.html#/preference`)
  await page.locator("h1").first().waitFor({ state: "visible" })
  const preferenceHeading = (await page.locator("h1").first().textContent())?.trim()
  await page.screenshot({
    path: path.join(artifactDirectory, `${label}-preference.png`),
    fullPage: true,
  })

  await page.goto(`chrome-extension://${extensionId}/options.html#/page-translation`)
  await page.locator("h1").first().waitFor({ state: "visible" })

  const translationModeSelect = page.getByRole("combobox").first()
  const translationModeBefore = (await translationModeSelect.textContent())?.trim()
  await translationModeSelect.click()
  await page.getByRole("option", { name: "仅显示翻译" }).click()
  await page.waitForFunction(() => {
    const select = document.querySelector('[data-slot="select-trigger"]')
    return select?.textContent?.includes("仅显示翻译")
  })

  const storedAfterChange = await page.evaluate(
    () =>
      new Promise((resolve) => {
        chrome.storage.local.get(null, resolve)
      }),
  )
  await page.reload({ waitUntil: "domcontentloaded" })
  await page.locator("h1").first().waitFor({ state: "visible" })
  const translationModeAfterReload = (
    await page.getByRole("combobox").first().textContent()
  )?.trim()
  await page.screenshot({
    path: path.join(artifactDirectory, `${label}-translation.png`),
    fullPage: true,
  })

  process.stdout.write(
    `${JSON.stringify(
      {
        extensionId,
        serviceWorker: worker.url(),
        initialHeading: initialHeading?.trim(),
        mainLandmarkCount,
        skipLinkCheck,
        searchDialogOpened,
        selectionHeading,
        inputHeading,
        preferenceHeading,
        translationHeading: (await page.locator("h1").first().textContent())?.trim(),
        translationModeBefore,
        translationModeAfterReload,
        storedTranslationMode: storedAfterChange.config?.translate?.mode ?? null,
        storageKeys: Object.keys(storedAfterChange),
        sidebarLinks: sidebarLinks.map((item) => item.trim()).filter(Boolean),
        screenshots: [
          path.join(artifactDirectory, `${label}-home.png`),
          path.join(artifactDirectory, `${label}-providers.png`),
          path.join(artifactDirectory, `${label}-selection-toolbar.png`),
          path.join(artifactDirectory, `${label}-input-translation.png`),
          path.join(artifactDirectory, `${label}-preference.png`),
          path.join(artifactDirectory, `${label}-translation.png`),
        ],
      },
      null,
      2,
    )}\n`,
  )
} finally {
  await context?.close()
  await rm(profileDirectory, { recursive: true, force: true })
}
