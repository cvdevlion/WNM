import { mkdir, rm } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "translation-fonts")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(profileRoot, `translation-fonts-${Date.now()}`)

if (!profileDirectory.startsWith(`${profileRoot}${path.sep}`)) {
  throw new Error("Refusing to use a profile outside the project temp directory")
}

const fixtureHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Chinese translation typography fixture</title>
    <style>
      body { margin: 0; color: #213330; background: #f6f0e4; font: 20px/1.75 Georgia, serif; }
      main { width: min(760px, calc(100% - 48px)); margin: 72px auto; }
      h1 { font-size: 48px; line-height: 1.08; }
      article { padding: 32px; border: 1px solid #d9cdb8; background: #fffaf0; }
    </style>
  </head>
  <body>
    <main>
      <h1>Typography belongs to the reading experience</h1>
      <article>
        <p>A reader may prefer a Song serif for essays, a Kai face for poetry, or the original webpage typeface.</p>
        <p>The source text must stay untouched when the Chinese translation typeface changes.</p>
      </article>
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
    viewport: { width: 1440, height: 1000 },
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
      body: JSON.stringify([["千里江山寒色远，芦花深处泊孤舟。"]]),
    })
  })

  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 20_000 }))
  const extensionId = new URL(worker.url()).host
  const page = context.pages()[0] ?? (await context.newPage())
  const options = await context.newPage()

  await options.goto(`chrome-extension://${extensionId}/options.html#/page-translation`, {
    waitUntil: "domcontentloaded",
  })
  await options.locator("h1").first().waitFor({ state: "visible" })
  const serifChoice = options.locator('[data-font-family="serif"]')
  await serifChoice.click()
  await options.waitForFunction(
    () =>
      document.querySelector('[data-font-family="serif"]')?.getAttribute("aria-checked") === "true",
  )

  const optionsScreenshot = path.join(artifactDirectory, "font-options-serif.png")
  await options.screenshot({ path: optionsScreenshot, fullPage: true })
  const previewEvidence = await options.evaluate(() => {
    const preview = document.querySelector(".read-frog-translated-block-content")
    return preview
      ? {
          property: getComputedStyle(preview)
            .getPropertyValue("--read-frog-translation-font-family")
            .trim(),
          computed: getComputedStyle(preview).fontFamily,
        }
      : null
  })

  await page.goto(fixtureUrl, { waitUntil: "domcontentloaded" })
  const popup = await context.newPage()
  await popup.goto(`chrome-extension://${extensionId}/popup.html`, {
    waitUntil: "domcontentloaded",
  })
  await popup.locator(".popup-shell").waitFor({ state: "visible" })
  const tabId = await popup.evaluate(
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
        translationNodeStyle: {
          ...config.translate.translationNodeStyle,
          fontFamily: "serif",
        },
      }
      await chrome.storage.local.set({ config })

      for (let attempt = 0; attempt < 20; attempt += 1) {
        try {
          await chrome.tabs.sendMessage(tab.id, {
            id: Date.now(),
            type: "askManagerToTogglePageTranslation",
            data: { enabled: true },
            timestamp: Date.now(),
          })
          return tab.id
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 150))
        }
      }
      throw new Error("Content translation manager did not become ready")
    },
    { targetUrl: fixtureUrl },
  )

  await page.bringToFront()
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".read-frog-translated-content-wrapper")].some((element) =>
        /[\u3400-\u9fff]/.test(element.textContent ?? ""),
      ),
    undefined,
    { timeout: 30_000 },
  )

  const serifEvidence = await page.evaluate(() => {
    const translation = document.querySelector(".read-frog-translated-block-content")
    const wrapper = translation?.closest(".read-frog-translated-content-wrapper")
    const source = document.querySelector("article p")
    return {
      wrapperLang: wrapper?.getAttribute("lang"),
      fontProperty: translation
        ? getComputedStyle(translation)
            .getPropertyValue("--read-frog-translation-font-family")
            .trim()
        : null,
      translatedFont: translation ? getComputedStyle(translation).fontFamily : null,
      sourceFont: source ? getComputedStyle(source).fontFamily : null,
    }
  })

  await popup.evaluate(async () => {
    const stored = await chrome.storage.local.get("config")
    const config = stored.config
    config.translate.translationNodeStyle = {
      ...config.translate.translationNodeStyle,
      fontFamily: "lisu",
    }
    await chrome.storage.local.set({ config })
  })
  await page.waitForFunction(
    () => {
      const translation = document.querySelector(".read-frog-translated-block-content")
      return getComputedStyle(translation ?? document.body)
        .getPropertyValue("--read-frog-translation-font-family")
        .includes("LiSu")
    },
    undefined,
    { timeout: 10_000 },
  )
  const lisuEvidence = await page.evaluate(() => {
    const translation = document.querySelector(".read-frog-translated-block-content")
    return translation
      ? {
          property: getComputedStyle(translation)
            .getPropertyValue("--read-frog-translation-font-family")
            .trim(),
          computed: getComputedStyle(translation).fontFamily,
        }
      : null
  })
  const pageScreenshot = path.join(artifactDirectory, "translated-page-lisu.png")
  await page.screenshot({ path: pageScreenshot, fullPage: true })

  await options.reload({ waitUntil: "domcontentloaded" })
  await options.locator("h1").first().waitFor({ state: "visible" })
  const persistedEvidence = {
    lisuSelected: await options.locator('[data-font-family="lisu"]').getAttribute("aria-checked"),
    fontChoiceCount: await options.locator("[data-font-family]").count(),
    customChoiceCount: await options.locator('[data-font-family="custom"]').count(),
  }

  const issues = []
  if (!previewEvidence?.property.includes("SimSun")) issues.push({ previewEvidence })
  if (serifEvidence.wrapperLang !== "zh") issues.push({ serifEvidence })
  if (!serifEvidence.fontProperty?.includes("Noto Serif CJK SC")) issues.push({ serifEvidence })
  if (!serifEvidence.sourceFont?.includes("Georgia")) issues.push({ serifEvidence })
  if (!lisuEvidence?.property.includes("LiSu")) issues.push({ lisuEvidence })
  if (persistedEvidence.lisuSelected !== "true") issues.push({ persistedEvidence })
  if (persistedEvidence.fontChoiceCount !== 6) issues.push({ persistedEvidence })
  if (persistedEvidence.customChoiceCount !== 0) issues.push({ persistedEvidence })
  if (requestCount === 0) issues.push({ requestCount })

  process.stdout.write(
    `${JSON.stringify(
      {
        browser: context.browser()?.version(),
        extensionId,
        fixtureUrl,
        tabId,
        requestCount,
        previewEvidence,
        serifEvidence,
        lisuEvidence,
        persistedEvidence,
        issueCount: issues.length,
        issues,
        screenshots: [optionsScreenshot, pageScreenshot],
      },
      null,
      2,
    )}\n`,
  )
  if (issues.length > 0) process.exitCode = 1
} finally {
  await context?.close()
  await new Promise((resolve) => server.close(resolve))
  await rm(profileDirectory, { recursive: true, force: true })
}
