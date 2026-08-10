import { mkdir, rm } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "complex-dom-translation")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(profileRoot, `complex-dom-${Date.now()}`)

if (!profileDirectory.startsWith(`${profileRoot}${path.sep}`)) {
  throw new Error("Refusing to use a profile outside the project temp directory")
}

const fixtureHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Complex DOM translation fixture</title>
    <style>
      body { margin: 0; background: #f5f0e5; color: #20302f; font: 17px/1.7 Georgia, serif; }
      main { width: min(820px, calc(100% - 48px)); margin: 48px auto 96px; }
      section, article, iframe { display: block; margin: 24px 0; padding: 18px; border: 1px solid #d8cdb8; background: #fffaf0; }
      iframe { box-sizing: border-box; width: 100%; min-height: 150px; }
      [contenteditable], textarea { box-sizing: border-box; width: 100%; padding: 12px; }
    </style>
  </head>
  <body>
    <main>
      <h1>Translation across complex document surfaces</h1>
      <article id="mutable"><p>This paragraph will be updated after its first translation.</p></article>
      <section id="protected">
        <div id="editor" contenteditable="true">Draft text must stay editable and untouched.</div>
        <textarea id="textarea">Textarea content must remain untouched.</textarea>
        <p id="notranslate" class="notranslate">This explicitly excluded sentence must remain untouched.</p>
      </section>
      <div id="existing-shadow"></div>
      <iframe id="existing-frame" srcdoc="<!doctype html><html lang='en'><body><main><h2>Embedded article</h2><p id='frame-copy'>This same-origin frame exists at first load.</p></main></body></html>"></iframe>
      <div id="late-surfaces"></div>
    </main>
    <script>
      const root = document.querySelector('#existing-shadow').attachShadow({ mode: 'open' })
      root.innerHTML = '<section><h2>Existing shadow article</h2><p id="shadow-copy">This open shadow root exists at first load.</p></section>'
    </script>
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
const fixtureUrl = `http://127.0.0.1:${address.port}/article`

let context
let requestCount = 0
try {
  context = await chromium.launchPersistentContext(profileDirectory, {
    executablePath: edgePath,
    headless: false,
    viewport: { width: 1360, height: 980 },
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
      body: JSON.stringify([["这是复杂页面兼容性测试生成的译文。"]]),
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
  await popup.locator(".popup-shell").waitFor({ state: "visible", timeout: 20_000 })
  const setup = await popup.evaluate(async ({ targetUrl }) => {
    const tab = (await chrome.tabs.query({})).find((candidate) => candidate.url === targetUrl)
    if (!tab?.id) throw new Error("Could not resolve fixture tab")
    let config
    for (let attempt = 0; attempt < 40 && !config; attempt += 1) {
      config = (await chrome.storage.local.get("config")).config
      if (!config) await new Promise((resolve) => setTimeout(resolve, 100))
    }
    if (!config) throw new Error("Extension config did not initialize")
    config.language = { ...config.language, sourceCode: "auto", targetCode: "cmn" }
    config.translate = {
      ...config.translate,
      providerId: "google-translate-default",
      mode: "bilingual",
      page: { ...config.translate.page, range: "all" },
      readingControl: { enabled: false },
      requestQueueConfig: { rate: 12, capacity: 12 },
      batchQueueConfig: { maxItemsPerBatch: 1, maxCharactersPerBatch: 220 },
    }
    await chrome.storage.local.set({ config })
    let sent = false
    for (let attempt = 0; attempt < 30 && !sent; attempt += 1) {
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
  }, { targetUrl: fixtureUrl })

  const translatedSelector = ".read-frog-translated-content-wrapper"
  await page.locator("#mutable").locator(translatedSelector).waitFor({
    state: "attached",
    timeout: 25_000,
  })
  await page.waitForFunction(
    (selector) =>
      Boolean(document.querySelector("#existing-shadow")?.shadowRoot?.querySelector(selector)),
    translatedSelector,
    { timeout: 25_000 },
  )
  const existingFrame = page.frameLocator("#existing-frame")
  await existingFrame.locator("#frame-copy").locator(translatedSelector).waitFor({
    state: "attached",
    timeout: 25_000,
  })

  await page.evaluate(() => {
    const lateHost = document.createElement("div")
    lateHost.id = "late-shadow"
    document.querySelector("#late-surfaces")?.append(lateHost)
    const lateRoot = lateHost.attachShadow({ mode: "open" })
    lateRoot.innerHTML = '<article><p id="late-shadow-copy">This shadow root was attached after translation started.</p></article>'

    const lateFrame = document.createElement("iframe")
    lateFrame.id = "late-frame"
    lateFrame.srcdoc = "<!doctype html><html lang='en'><body><main><p id='late-frame-copy'>This frame was appended after translation started.</p></main></body></html>"
    document.querySelector("#late-surfaces")?.append(lateFrame)
  })

  await page.waitForFunction(
    (selector) => Boolean(document.querySelector("#late-shadow")?.shadowRoot?.querySelector(selector)),
    translatedSelector,
    { timeout: 25_000 },
  )
  const lateFrame = page.frameLocator("#late-frame")
  await lateFrame.locator("#late-frame-copy").locator(translatedSelector).waitFor({
    state: "attached",
    timeout: 25_000,
  })

  await page.evaluate(() => {
    const mutable = document.querySelector("#mutable p")
    if (mutable) mutable.firstChild.textContent = "This paragraph changed without replacing its DOM node."
  })
  await page.waitForFunction(
    (selector) => document.querySelector("#mutable")?.querySelectorAll(selector).length === 1,
    translatedSelector,
    { timeout: 25_000 },
  )
  await page.waitForTimeout(800)

  const evidence = await page.evaluate((selector) => {
    const shadowWrapperCount =
      document.querySelector("#existing-shadow")?.shadowRoot?.querySelectorAll(selector).length ?? 0
    const lateShadowWrapperCount =
      document.querySelector("#late-shadow")?.shadowRoot?.querySelectorAll(selector).length ?? 0
    return {
      mainWrapperCount: document.querySelectorAll(selector).length,
      mutableWrapperCount: document.querySelector("#mutable")?.querySelectorAll(selector).length ?? 0,
      shadowWrapperCount,
      lateShadowWrapperCount,
      editorWrapperCount: document.querySelector("#editor")?.querySelectorAll(selector).length ?? 0,
      editorText: document.querySelector("#editor")?.textContent,
      textareaWrapperCount: document.querySelector("#textarea")?.querySelectorAll(selector).length ?? 0,
      textareaValue: document.querySelector("#textarea")?.value,
      notranslateWrapperCount:
        document.querySelector("#notranslate")?.querySelectorAll(selector).length ?? 0,
      horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }
  }, translatedSelector)
  evidence.existingFrameWrapperCount = await existingFrame.locator(translatedSelector).count()
  evidence.lateFrameWrapperCount = await lateFrame.locator(translatedSelector).count()

  const screenshot = path.join(artifactDirectory, "complex-dom-translated.png")
  await page.screenshot({ path: screenshot, fullPage: true })

  if (
    evidence.mainWrapperCount === 0 ||
    evidence.mutableWrapperCount !== 1 ||
    evidence.shadowWrapperCount === 0 ||
    evidence.lateShadowWrapperCount === 0 ||
    evidence.existingFrameWrapperCount === 0 ||
    evidence.lateFrameWrapperCount === 0 ||
    evidence.editorWrapperCount !== 0 ||
    evidence.textareaWrapperCount !== 0 ||
    evidence.notranslateWrapperCount !== 0 ||
    evidence.horizontalOverflow
  ) {
    throw new Error(`Invalid complex DOM evidence: ${JSON.stringify(evidence)}`)
  }

  await popup.evaluate(async (tabId) => {
    await chrome.runtime.sendMessage({
      id: Date.now(),
      type: "tryToSetEnablePageTranslationByTabId",
      data: { tabId, enabled: false },
      timestamp: Date.now(),
    })
  }, setup.tabId)
  await page.waitForFunction(
    (selector) => document.querySelectorAll(selector).length === 0,
    translatedSelector,
    { timeout: 15_000 },
  )
  await page.waitForFunction(
    (selector) =>
      !document.querySelector("#existing-shadow")?.shadowRoot?.querySelector(selector) &&
      !document.querySelector("#late-shadow")?.shadowRoot?.querySelector(selector),
    translatedSelector,
    { timeout: 15_000 },
  )
  await existingFrame.locator(translatedSelector).first().waitFor({ state: "detached", timeout: 15_000 })
  await lateFrame.locator(translatedSelector).first().waitFor({ state: "detached", timeout: 15_000 })

  process.stdout.write(
    `${JSON.stringify(
      {
        browser: context.browser()?.version(),
        extensionId,
        requestCount,
        evidence,
        screenshot,
        restored: true,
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
