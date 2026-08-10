import { mkdir, rm } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "selection-translation")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(profileRoot, "selection-" + Date.now())

if (!profileDirectory.startsWith(profileRoot + path.sep)) {
  throw new Error("Refusing to use a profile outside the project temp directory")
}

const sourceText =
  "A good translation interface should preserve context without interrupting the reader."
const translatedText = "好的翻译界面应当保留上下文，同时不打断读者。"
const fixtureHtml =
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>Selection translation fixture</title></head>' +
  '<body style="margin:0;background:#f4f0e8;color:#1f302f">' +
  '<main style="max-width:760px;margin:80px auto;padding:48px;background:#fff;' +
  'border:1px solid #ddd3c2;font:18px/1.8 Georgia,serif">' +
  '<p id="selection-target">' +
  sourceText +
  "</p></main></body></html>"

await mkdir(artifactDirectory, { recursive: true })
await mkdir(profileDirectory, { recursive: true })

const server = createServer((_request, response) => {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" })
  response.end(fixtureHtml)
})
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
const address = server.address()
if (!address || typeof address === "string") throw new Error("Fixture server did not start")
const fixtureOrigin = "http://127.0.0.1:" + address.port
const fixtureUrl = fixtureOrigin + "/"

let context
let requestCount = 0
try {
  context = await chromium.launchPersistentContext(profileDirectory, {
    executablePath: edgePath,
    headless: false,
    viewport: { width: 1280, height: 860 },
    args: [
      "--disable-extensions-except=" + extensionPath,
      "--load-extension=" + extensionPath,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-features=msEdgeSidebarV2",
    ],
  })
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: fixtureOrigin,
  })
  await context.route("https://translate-pa.googleapis.com/**", async (route) => {
    requestCount += 1
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([[translatedText]]),
    })
  })

  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 20_000 }))
  const extensionId = new URL(worker.url()).host
  const settingsPage = await context.newPage()
  await settingsPage.goto("chrome-extension://" + extensionId + "/popup.html", {
    waitUntil: "domcontentloaded",
  })
  await settingsPage.locator(".popup-shell").waitFor({ state: "visible", timeout: 15_000 })
  await settingsPage.evaluate(async () => {
    const stored = await chrome.storage.local.get("config")
    const config = stored.config
    config.uiLanguage = "zh-CN"
    config.language = { ...config.language, sourceCode: "auto", targetCode: "cmn" }
    config.selectionToolbar = {
      ...config.selectionToolbar,
      enabled: true,
      features: {
        ...config.selectionToolbar.features,
        translate: {
          ...config.selectionToolbar.features.translate,
          enabled: true,
          providerId: "google-translate-default",
        },
      },
      saveSuggestion: { ...config.selectionToolbar.saveSuggestion, enabled: false },
    }
    await chrome.storage.local.set({ config })
  })
  await settingsPage.close()

  const page = context.pages()[0] ?? (await context.newPage())
  await page.goto(fixtureUrl, { waitUntil: "domcontentloaded" })
  await page.bringToFront()
  await page.locator('[data-slot="selection-toolbar-surface"]').waitFor({
    state: "attached",
    timeout: 15_000,
  })

  await page.locator("#selection-target").evaluate((element) => {
    const rect = element.getBoundingClientRect()
    element.dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        button: 0,
        clientX: rect.left + 8,
        clientY: rect.top + 8,
      }),
    )
    const range = document.createRange()
    range.selectNodeContents(element)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    element.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        button: 0,
        clientX: rect.right - 8,
        clientY: rect.bottom - 8,
      }),
    )
  })

  const toolbar = page.locator('[data-slot="selection-toolbar-surface"]')
  await toolbar.waitFor({ state: "visible", timeout: 15_000 })
  await toolbar.locator('[data-slot="selection-popover-trigger"]').click()

  const popover = page.locator('[data-slot="selection-popover-content"]')
  await popover.waitFor({ state: "visible", timeout: 15_000 })
  try {
    await popover.getByText(translatedText).waitFor({ state: "visible", timeout: 20_000 })
  } catch (error) {
    const evidence = {
      requestCount,
      popoverText: await popover.textContent(),
      config: await worker.evaluate(async () => (await chrome.storage.local.get("config")).config),
    }
    throw new Error(`Selection translation did not complete: ${JSON.stringify(evidence)}`, {
      cause: error,
    })
  }
  await popover.getByRole("heading", { name: "翻译" }).waitFor({ state: "visible" })

  const bilingualCopy = popover.getByRole("button", { name: "复制原文与译文" })
  await bilingualCopy.click()
  const copyOutcomeButton = popover.getByRole("button", {
    name: /已复制|复制失败/,
  })
  await copyOutcomeButton.waitFor({ state: "visible", timeout: 5_000 })
  const copyOutcome = await copyOutcomeButton.getAttribute("aria-label")
  if (copyOutcome !== "已复制") {
    throw new Error("The browser rejected the bilingual clipboard write")
  }
  const expectedClipboardText = sourceText + "\n\n" + translatedText

  const screenshot = path.join(artifactDirectory, "selection-card.png")
  await page.screenshot({ path: screenshot, fullPage: true })
  await popover.getByRole("button", { name: "Close" }).click()
  await popover.waitFor({ state: "hidden", timeout: 10_000 })

  process.stdout.write(
    JSON.stringify(
      {
        browserVersion: context.browser()?.version(),
        extensionId,
        requestCount,
        translatedTextVisible: true,
        localizedTitleVisible: true,
        bilingualCopySuccessState: true,
        expectedClipboardText,
        closedPopoverHidden: true,
        screenshot,
      },
      null,
      2,
    ) + "\n",
  )
} finally {
  await context?.close()
  server.close()
  await rm(profileDirectory, { recursive: true, force: true })
}
