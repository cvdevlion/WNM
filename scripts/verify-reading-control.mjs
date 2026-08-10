import { mkdir, rm } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "reading-control")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(
  profileRoot,
  `reading-control-profile-${new Date().toISOString().replaceAll(/[:.]/g, "-")}`,
)

if (!profileDirectory.startsWith(`${profileRoot}${path.sep}`)) {
  throw new Error("Refusing to use a profile outside the project temp directory")
}

const fixtureHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Wang Zhong Wang reading surface</title>
    <style>
      body { margin: 0; color: #20302f; background: #f7f2e8; font: 18px/1.72 Georgia, serif; }
      main { width: min(760px, calc(100% - 48px)); margin: 64px auto 120px; }
      h1 { max-width: 680px; font-size: 46px; line-height: 1.08; }
      p, li { max-width: 680px; }
      blockquote { margin: 30px 0; padding: 8px 24px; border-left: 4px solid #d5aa5c; background: #fffaf0; }
      table { width: 100%; margin-top: 30px; border-collapse: collapse; font: 15px/1.5 system-ui; }
      th, td { padding: 12px; border: 1px solid #d7cdbb; text-align: left; }
    </style>
  </head>
  <body>
    <main>
      <h1>Translation should feel native to the page</h1>
      <p>A useful bilingual view preserves the rhythm of the original article while making every translated paragraph easy to find.</p>
      <h2>Different structures need different treatment</h2>
      <ul>
        <li>Headings should remain visually connected.</li>
        <li>Lists should stay compact and scannable.</li>
      </ul>
      <blockquote>A quotation already has hierarchy, so its translation only needs a gentle secondary signal.</blockquote>
      <table>
        <thead><tr><th>Surface</th><th>Expected behavior</th></tr></thead>
        <tbody><tr><td>Article</td><td>Comfortable bilingual reading</td></tr></tbody>
      </table>
    </main>
  </body>
</html>`

await mkdir(artifactDirectory, { recursive: true })
await mkdir(profileDirectory, { recursive: true })

const server = createServer((_request, response) => {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" })
  response.end(fixtureHtml)
})
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
const address = server.address()
if (!address || typeof address === "string") throw new Error("Fixture server did not start")
const fixtureUrl = `http://127.0.0.1:${address.port}/`

let context
let requestCount = 0
try {
  context = await chromium.launchPersistentContext(profileDirectory, {
    executablePath: edgePath,
    headless: false,
    viewport: { width: 1360, height: 940 },
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-features=msEdgeSidebarV2",
    ],
  })

  await context.route("https://translate-pa.googleapis.com/**", async (route) => {
    requestCount += 1
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        ["\u8fd9\u662f\u6c6a\u4e2d\u738b\u751f\u6210\u7684\u6d4b\u8bd5\u8bd1\u6587\u3002"],
      ]),
    })
  })

  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 20_000 }))
  const extensionId = new URL(worker.url()).host
  const page = context.pages()[0] ?? (await context.newPage())
  await page.goto(fixtureUrl, { waitUntil: "domcontentloaded" })

  const popup = await context.newPage()
  await popup.goto(`chrome-extension://${extensionId}/popup.html`, {
    waitUntil: "domcontentloaded",
  })
  await popup.locator(".popup-shell").waitFor({ state: "visible" })
  const setup = await popup.evaluate(
    async ({ targetUrl }) => {
      const tab = (await chrome.tabs.query({})).find((candidate) => candidate.url === targetUrl)
      if (!tab?.id) throw new Error("Could not resolve fixture tab")
      const stored = await chrome.storage.local.get("config")
      const config = stored.config
      config.language = { ...config.language, sourceCode: "auto", targetCode: "cmn" }
      config.translate = {
        ...config.translate,
        providerId: "google-translate-default",
        mode: "bilingual",
        page: { ...config.translate.page, range: "all" },
        requestQueueConfig: { rate: 8, capacity: 8 },
        batchQueueConfig: { maxItemsPerBatch: 1, maxCharactersPerBatch: 220 },
      }
      await chrome.storage.local.set({ config })
      let sent = false
      for (let attempt = 0; attempt < 20 && !sent; attempt += 1) {
        try {
          await chrome.tabs.sendMessage(tab.id, {
            id: Date.now(),
            type: "askManagerToTogglePageTranslation",
            data: { enabled: true },
            timestamp: Date.now(),
          })
          sent = true
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 150))
        }
      }
      if (!sent) throw new Error("Content translation manager did not become ready")
      return { tabId: tab.id }
    },
    { targetUrl: fixtureUrl },
  )

  await page.bringToFront()
  const control = page.locator(".wang-reading-control")
  try {
    await control.waitFor({ state: "visible", timeout: 20_000 })
  } catch (error) {
    const diagnostics = await page.evaluate(() => ({
      hosts: [...document.querySelectorAll("*")]
        .filter((element) => element.shadowRoot)
        .map((element) => ({
          tag: element.tagName,
          classes: element.className,
          attributes: [...element.attributes].map((attribute) => [attribute.name, attribute.value]),
          shadowText: element.shadowRoot?.textContent?.slice(0, 240),
        })),
      wrapperCount: document.querySelectorAll(".read-frog-translated-content-wrapper").length,
    }))
    const storedState = await popup.evaluate(async (tabId) => {
      const session = await chrome.storage.session.get(null)
      return { tabId, session }
    }, setup.tabId)
    throw new Error(
      `Reading control did not appear: ${JSON.stringify({ diagnostics, storedState })}`,
      {
        cause: error,
      },
    )
  }
  const compactButton = control.locator(".wang-reading-control__collapsed-button")
  await compactButton.waitFor({ state: "visible" })
  const compactWidthsDuringTranslation = []
  for (let sample = 0; sample < 8; sample += 1) {
    const bounds = await compactButton.boundingBox()
    if (bounds) compactWidthsDuringTranslation.push(bounds.width)
    await page.waitForTimeout(40)
  }
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".read-frog-translated-content-wrapper")].some((element) =>
        /[\u3400-\u9fff]/.test(element.textContent ?? ""),
      ),
    undefined,
    { timeout: 30_000 },
  )

  await page.waitForFunction(() => {
    const host = document.querySelector("[data-wang-reading-control]")
    const button = host?.shadowRoot?.querySelector(".wang-reading-control__collapsed-button")
    return button instanceof HTMLElement && button.getBoundingClientRect().width <= 52
  })
  await page.waitForTimeout(350)
  const completedCompactText = (await compactButton.textContent())?.trim() ?? ""
  const compactBounds = await compactButton.boundingBox()
  if (!compactBounds) throw new Error("Could not measure compact reading control")

  const settingsPage = await context.newPage()
  await settingsPage.goto(`chrome-extension://${extensionId}/options.html#/preference`, {
    waitUntil: "domcontentloaded",
  })
  await settingsPage.locator("#theme").waitFor({ state: "visible" })
  const themeModeTrigger = settingsPage.locator('#theme [role="combobox"]')
  await themeModeTrigger.click()
  await settingsPage.getByRole("option", { name: /深色|Dark/i }).click()
  const readingControlThemes = []
  for (const preset of ["paper", "moon", "mono"]) {
    await settingsPage.locator(`[data-theme-preview="${preset}"]`).click()
    await page.waitForFunction(
      ({ expectedPreset }) => {
        const host = document.querySelector("[data-wang-reading-control]")
        return host?.classList.contains("dark") && host.dataset.wangTheme === expectedPreset
      },
      { expectedPreset: preset },
    )
    readingControlThemes.push(
      await page.evaluate(() => {
        const host = document.querySelector("[data-wang-reading-control]")
        const style = host ? getComputedStyle(host) : null
        return {
          mode: host?.classList.contains("dark") ? "dark" : "light",
          preset: host?.dataset.wangTheme,
          paper: style?.getPropertyValue("--wang-control-paper").trim(),
          forest: style?.getPropertyValue("--wang-control-forest").trim(),
        }
      }),
    )
  }
  await settingsPage.locator('[data-theme-preview="paper"]').click()
  await themeModeTrigger.click()
  await settingsPage.getByRole("option", { name: /浅色|Light/i }).click()
  await page.waitForFunction(() => {
    const host = document.querySelector("[data-wang-reading-control]")
    return host?.classList.contains("light") && host.dataset.wangTheme === "paper"
  })

  const dragStart = {
    x: compactBounds.x + compactBounds.width / 2,
    y: compactBounds.y + compactBounds.height / 2,
  }
  await page.mouse.move(dragStart.x, dragStart.y)
  await page.mouse.down()
  for (let step = 1; step <= 8; step += 1) {
    await page.mouse.move(dragStart.x - (240 * step) / 8, dragStart.y - (150 * step) / 8)
    await page.waitForTimeout(20)
  }
  await page.mouse.up()
  await page.waitForFunction(() => {
    const host = document.querySelector("[data-wang-reading-control]")
    const controlElement = host?.shadowRoot?.querySelector(".wang-reading-control")
    return controlElement?.getAttribute("data-dragging") === "false"
  })

  const draggedCompactBounds = await compactButton.boundingBox()
  const collapsedAfterDrag = (await control.getAttribute("data-collapsed")) === "true"
  let storedDragPosition = null
  for (let attempt = 0; attempt < 20 && !storedDragPosition; attempt += 1) {
    storedDragPosition = await popup.evaluate(async () => {
      const stored = await chrome.storage.local.get("readingControlPosition")
      return stored.readingControlPosition ?? null
    })
    if (!storedDragPosition) await page.waitForTimeout(50)
  }
  const compactScreenshot = path.join(artifactDirectory, "reading-control-compact.png")
  await page.screenshot({ path: compactScreenshot, fullPage: true })

  await compactButton.click()
  const collapseButton = control.locator(".wang-reading-control__icon-button")
  await collapseButton.waitFor({ state: "visible" })
  const expandedBounds = await control.boundingBox()
  const expandedScreenshot = path.join(artifactDirectory, "reading-control-expanded.png")
  await page.screenshot({ path: expandedScreenshot, fullPage: true })

  await collapseButton.click()
  await compactButton.waitFor({ state: "visible" })
  await page.waitForTimeout(350)
  const collapsedAfterToggleBounds = await control.boundingBox()
  await compactButton.click()
  await collapseButton.waitFor({ state: "visible" })

  await control.getByRole("button", { name: /原文|Original/i }).click()
  await page.waitForFunction(
    () => document.querySelectorAll(".read-frog-translated-content-wrapper").length === 0,
    undefined,
    { timeout: 30_000 },
  )
  const controlVisibleInOriginalMode = await control.isVisible()
  const originalModeSelected =
    (await control.getByRole("button", { name: /原文|Original/i }).getAttribute("aria-pressed")) ===
    "true"

  const requestCountBeforeOriginalResume = requestCount
  await control.getByRole("button", { name: /^(对照|Bilingual)$/i }).click()
  await page.waitForFunction(
    () =>
      document.body.innerText.includes("Translation should feel native to the page") &&
      /[\u3400-\u9fff]/.test(document.body.innerText),
    undefined,
    { timeout: 30_000 },
  )
  const originalResumeUsedCache = requestCount === requestCountBeforeOriginalResume
  const controlRemainedExpandedAfterResume =
    (await control.getAttribute("data-collapsed")) === "false"

  const pageEvidence = await page.evaluate(() => {
    const wrappers = [...document.querySelectorAll(".read-frog-translated-content-wrapper")]
    const host = document.querySelector("[data-wang-reading-control]")
    const controlElement = host?.shadowRoot?.querySelector(".wang-reading-control")
    const firstBlock = document.querySelector(".read-frog-translated-block-content")
    const headingTranslation = document.querySelector("h1 .read-frog-translated-block-content")
    return {
      wrapperCount: wrappers.length,
      controlStatus: controlElement?.getAttribute("data-status"),
      controlCollapsed: controlElement?.getAttribute("data-collapsed"),
      controlText: controlElement?.textContent?.replace(/\s+/g, " ").trim(),
      blockColor: firstBlock ? getComputedStyle(firstBlock).color : null,
      blockBorder: firstBlock ? getComputedStyle(firstBlock).borderInlineStartWidth : null,
      headingFontSize: headingTranslation ? getComputedStyle(headingTranslation).fontSize : null,
      pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }
  })
  const evidence = {
    ...pageEvidence,
    compactBounds,
    completedCompactText,
    compactWidthsDuringTranslation,
    readingControlThemes,
    draggedCompactBounds,
    collapsedAfterDrag,
    expandedBounds,
    collapsedAfterToggleBounds,
    storedDragPosition,
    controlVisibleInOriginalMode,
    originalModeSelected,
    resumedFromOriginalMode: true,
    originalResumeUsedCache,
    controlRemainedExpandedAfterResume,
  }

  let stableRequestCount = requestCount
  let stableSamples = 0
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await page.waitForTimeout(200)
    if (requestCount === stableRequestCount) {
      stableSamples += 1
      if (stableSamples >= 2) break
    } else {
      stableRequestCount = requestCount
      stableSamples = 0
    }
  }
  const requestCountAfterInitialTranslation = requestCount
  await control.getByRole("button", { name: /^(译文|Translation)$/i }).click()
  await page.waitForFunction(
    () =>
      !document.body.innerText.includes("Translation should feel native to the page") &&
      /[\u3400-\u9fff]/.test(document.body.innerText),
    undefined,
    { timeout: 30_000 },
  )
  evidence.translationOnlyRequestCount = requestCount

  await control.getByRole("button", { name: /^(对照|Bilingual)$/i }).click()
  await page.waitForFunction(
    () =>
      document.body.innerText.includes("Translation should feel native to the page") &&
      /[\u3400-\u9fff]/.test(document.body.innerText),
    undefined,
    { timeout: 30_000 },
  )
  evidence.bilingualRequestCount = requestCount
  evidence.modeSwitchUsedCache =
    requestCount === requestCountAfterInitialTranslation &&
    evidence.translationOnlyRequestCount === requestCountAfterInitialTranslation

  await popup.evaluate(async () => {
    const stored = await chrome.storage.local.get("config")
    const config = stored.config
    config.translate = {
      ...config.translate,
      translationNodeStyle: {
        ...config.translate.translationNodeStyle,
        color: "#b84c35",
      },
    }
    await chrome.storage.local.set({ config })
  })
  await page.waitForFunction(
    () => {
      const block = document.querySelector(".read-frog-translated-block-content")
      return block ? getComputedStyle(block).color === "rgb(184, 76, 53)" : false
    },
    undefined,
    { timeout: 10_000 },
  )
  evidence.customizedBlockColor = await page
    .locator(".read-frog-translated-block-content")
    .first()
    .evaluate((element) => getComputedStyle(element).color)

  await popup.evaluate(async () => {
    const stored = await chrome.storage.local.get("config")
    const config = stored.config
    config.translate = { ...config.translate, readingControl: { enabled: false } }
    await chrome.storage.local.set({ config })
  })
  await control.waitFor({ state: "hidden", timeout: 10_000 })
  evidence.hiddenControlCount = await control.count()

  await popup.evaluate(async () => {
    const stored = await chrome.storage.local.get("config")
    const config = stored.config
    config.translate = { ...config.translate, readingControl: { enabled: true } }
    await chrome.storage.local.set({ config })
  })
  await control.waitFor({ state: "visible", timeout: 10_000 })

  await popup.evaluate(async (tabId) => {
    await chrome.tabs.sendMessage(tabId, {
      id: Date.now(),
      type: "askManagerToTogglePageTranslation",
      data: { enabled: false },
      timestamp: Date.now(),
    })
  }, setup.tabId)
  await page.waitForFunction(
    () => document.querySelectorAll(".read-frog-translated-content-wrapper").length === 0,
    undefined,
    { timeout: 30_000 },
  )
  await control.waitFor({ state: "hidden", timeout: 10_000 })

  await popup.evaluate(async (tabId) => {
    await chrome.tabs.sendMessage(tabId, {
      id: Date.now(),
      type: "askManagerToTogglePageTranslation",
      data: { enabled: true },
      timestamp: Date.now(),
    })
  }, setup.tabId)
  await page.waitForFunction(
    () => {
      const host = document.querySelector("[data-wang-reading-control]")
      const controlElement = host?.shadowRoot?.querySelector(".wang-reading-control")
      return (
        controlElement?.getAttribute("data-mode") !== "original" &&
        controlElement?.getAttribute("data-collapsed") === "true"
      )
    },
    undefined,
    { timeout: 10_000 },
  )
  evidence.newSessionCollapsed = (await control.getAttribute("data-collapsed")) === "true"

  await popup.evaluate(async (tabId) => {
    await chrome.tabs.sendMessage(tabId, {
      id: Date.now(),
      type: "askManagerToTogglePageTranslation",
      data: { enabled: false },
      timestamp: Date.now(),
    })
  }, setup.tabId)
  await page.waitForFunction(
    () => document.querySelectorAll(".read-frog-translated-content-wrapper").length === 0,
    undefined,
    { timeout: 15_000 },
  )

  if (
    evidence.pageOverflow ||
    evidence.wrapperCount === 0 ||
    requestCount === 0 ||
    evidence.customizedBlockColor !== "rgb(184, 76, 53)" ||
    evidence.hiddenControlCount !== 0 ||
    evidence.completedCompactText !== "" ||
    !evidence.controlVisibleInOriginalMode ||
    !evidence.originalModeSelected ||
    !evidence.resumedFromOriginalMode ||
    !evidence.originalResumeUsedCache ||
    !evidence.controlRemainedExpandedAfterResume ||
    !evidence.newSessionCollapsed ||
    !evidence.collapsedAfterDrag ||
    !evidence.draggedCompactBounds ||
    Math.abs(evidence.draggedCompactBounds.x - compactBounds.x) < 180 ||
    Math.abs(evidence.draggedCompactBounds.y - compactBounds.y) < 100 ||
    evidence.draggedCompactBounds.x < 12 ||
    evidence.draggedCompactBounds.y < 12 ||
    !evidence.storedDragPosition ||
    evidence.compactWidthsDuringTranslation.length === 0 ||
    evidence.compactWidthsDuringTranslation.some((width) => width > 52) ||
    !evidence.expandedBounds ||
    !evidence.collapsedAfterToggleBounds ||
    Math.abs(
      evidence.expandedBounds.x +
        evidence.expandedBounds.width -
        evidence.collapsedAfterToggleBounds.x -
        evidence.collapsedAfterToggleBounds.width,
    ) > 2 ||
    Math.abs(
      evidence.expandedBounds.y +
        evidence.expandedBounds.height -
        evidence.collapsedAfterToggleBounds.y -
        evidence.collapsedAfterToggleBounds.height,
    ) > 2 ||
    new Set(evidence.readingControlThemes.map((theme) => theme.forest)).size !== 3 ||
    evidence.readingControlThemes.some(
      (theme) => theme.mode !== "dark" || !theme.preset || !theme.paper || !theme.forest,
    ) ||
    Math.abs(evidence.storedDragPosition.left - evidence.draggedCompactBounds.x) > 2 ||
    Math.abs(evidence.storedDragPosition.top - evidence.draggedCompactBounds.y) > 2 ||
    !compactBounds ||
    compactBounds.width > 180 ||
    compactBounds.height > 52
  ) {
    throw new Error(`Invalid reading-control evidence: ${JSON.stringify(evidence)}`)
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        browser: context.browser()?.version(),
        extensionId,
        fixtureUrl,
        tabId: setup.tabId,
        requestCount,
        evidence,
        restoredWrapperCount: await page.locator(".read-frog-translated-content-wrapper").count(),
        screenshots: [compactScreenshot, expandedScreenshot],
      },
      null,
      2,
    )}\n`,
  )
} finally {
  await context?.close()
  await new Promise((resolve) => server.close(resolve))
  await rm(profileDirectory, { recursive: true, force: true })
}
