import { mkdir, rm } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "phase-2")
const profileDirectory = path.join(
  workspaceRoot,
  ".tmp",
  `edge-profile-${new Date().toISOString().replaceAll(/[:.]/g, "-")}`,
)
const profileRoot = path.join(workspaceRoot, ".tmp")
if (!profileDirectory.startsWith(`${profileRoot}${path.sep}`)) {
  throw new Error("Refusing to use a browser profile outside the project temp directory")
}

const fixtureHtml = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Wang Zhong Wang browser test</title></head>
  <body>
    <main style="max-width:720px;margin:60px auto;font:18px/1.7 Georgia,serif;color:#17232b">
      <h1>A quiet page for translation testing</h1>
      <p>Good translation tools should make the original page easier to read without taking over the reading experience.</p>
      <p>This local fixture verifies that the built extension can load its content script on an ordinary web page.</p>
      <label for="translation-input" style="display:block;margin-top:28px;font:600 13px/1.4 system-ui">Input translation fixture</label>
      <textarea id="translation-input" style="box-sizing:border-box;width:100%;min-height:96px;margin-top:8px;padding:14px;border:1px solid #c9c2b4;border-radius:8px;font:16px/1.6 system-ui"></textarea>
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
let translationRequestCount = 0
const translationRequests = []
try {
  context = await chromium.launchPersistentContext(profileDirectory, {
    executablePath: edgePath,
    headless: false,
    viewport: { width: 1280, height: 820 },
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-features=msEdgeSidebarV2",
    ],
  })

  // Keep the browser test deterministic and offline: exercise the extension's
  // real Google provider pipeline while replacing only the remote response.
  await context.route("https://translate-pa.googleapis.com/**", async (route) => {
    const requestBody = JSON.parse(route.request().postData() ?? "null")
    const sourceItems = requestBody?.[0]?.[0]
    const itemCount = Array.isArray(sourceItems) ? sourceItems.length : 1
    translationRequestCount += 1
    translationRequests.push(route.request().postData())
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([Array.from({ length: itemCount }, () => "这是浏览器测试生成的译文。")]),
    })
  })

  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 20_000 }))
  const extensionId = new URL(worker.url()).host
  const contentPage = context.pages()[0] ?? (await context.newPage())
  const contentDiagnostics = []
  contentPage.on("console", (message) => {
    contentDiagnostics.push({ type: message.type(), text: message.text() })
  })
  contentPage.on("pageerror", (error) => {
    contentDiagnostics.push({ type: "pageerror", text: error.message })
  })
  await contentPage.goto(fixtureUrl, { waitUntil: "domcontentloaded" })
  await contentPage.bringToFront()
  const contentTab = await worker.evaluate(async (url) => {
    const tabs = await chrome.tabs.query({ url })
    return tabs[0]
  }, fixtureUrl)
  if (typeof contentTab?.id !== "number") throw new Error("Could not resolve fixture tab")
  const contentTabId = contentTab.id

  const popupUrl = `chrome-extension://${extensionId}/popup.html`
  const popupPagePromise = context.waitForEvent("page", { timeout: 10_000 })
  const client = await context.newCDPSession(contentPage)
  await client.send("Target.createTarget", { url: "about:blank", background: true })
  const popupPage = await popupPagePromise
  await worker.evaluate((tabId) => chrome.tabs.update(tabId, { active: true }), contentTabId)
  await popupPage.goto(popupUrl)
  await popupPage.waitForLoadState("domcontentloaded")
  await popupPage.locator(".popup-shell").waitFor({ state: "visible" })

  await popupPage.evaluate(async () => {
    const stored = await chrome.storage.local.get("config")
    const config = stored.config
    config.selectionToolbar = {
      ...config.selectionToolbar,
      enabled: true,
      features: {
        ...config.selectionToolbar.features,
        translate: {
          ...config.selectionToolbar.features.translate,
          enabled: true,
          providerId: config.translate.providerId,
        },
        speak: { enabled: false },
      },
      saveSuggestion: { ...config.selectionToolbar.saveSuggestion, enabled: false },
    }
    config.inputTranslation = {
      ...config.inputTranslation,
      enabled: true,
      providerId: config.translate.providerId,
      fromLang: "eng",
      toLang: "cmn",
      enableCycle: false,
      timeThreshold: 1000,
    }
    await chrome.storage.local.set({ config })
  })

  const inputFixture = contentPage.locator("#translation-input")
  await inputFixture.fill("Translate this note")
  await inputFixture.press("Space")
  await inputFixture.press("Space")
  await inputFixture.press("Space")
  await contentPage.waitForFunction(
    () => document.querySelector("#translation-input")?.value === "这是浏览器测试生成的译文。",
    undefined,
    { timeout: 20_000 },
  )
  const inputTranslationValue = await inputFixture.inputValue()
  const inputScreenshot = path.join(artifactDirectory, "input-translation.png")
  await contentPage.screenshot({ path: inputScreenshot })
  await inputFixture.evaluate((element) => element.blur())

  const selectionToolbar = contentPage.locator('[data-slot="selection-toolbar-surface"]')
  try {
    await selectionToolbar.waitFor({ state: "attached", timeout: 15_000 })
  } catch (error) {
    const shadowEvidence = await contentPage.evaluate(() =>
      Array.from(document.querySelectorAll("*"))
        .filter((element) => element.shadowRoot)
        .map((element) => ({
          tagName: element.tagName,
          id: element.id,
          text: element.shadowRoot?.textContent?.slice(0, 200),
        })),
    )
    throw new Error(
      `Selection UI did not mount: ${JSON.stringify({ contentDiagnostics, shadowEvidence })}`,
      { cause: error },
    )
  }
  const selectionParagraph = contentPage.locator("p").first()
  await selectionParagraph.evaluate((element) => {
    const rect = element.getBoundingClientRect()
    element.dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        button: 0,
        clientX: rect.left + 30,
        clientY: rect.top + 12,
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
        clientX: rect.right - 20,
        clientY: rect.bottom - 8,
      }),
    )
  })
  await selectionToolbar.waitFor({ state: "visible", timeout: 15_000 })
  await contentPage.locator('[data-slot="selection-popover-trigger"]').click()
  const selectionPopover = contentPage.locator('[data-slot="selection-popover-content"]')
  await selectionPopover.waitFor({ state: "visible", timeout: 15_000 })
  await selectionPopover.getByText("这是浏览器测试生成的译文。").waitFor({
    state: "visible",
    timeout: 20_000,
  })
  const selectionScreenshot = path.join(artifactDirectory, "selection-translation.png")
  await contentPage.screenshot({ path: selectionScreenshot, fullPage: true })
  await selectionPopover.getByRole("button", { name: "Close" }).click()

  const modes = await popupPage.locator('[role="radio"]').allTextContents()
  const modeStates = await popupPage.locator('[role="radio"]').evaluateAll((elements) =>
    elements.map((element) => ({
      label: element.textContent?.trim(),
      checked: element.getAttribute("aria-checked"),
      disabled: element.hasAttribute("disabled"),
    })),
  )
  const manifest = await worker.evaluate(() => chrome.runtime.getManifest())
  const tabs = await worker.evaluate(() => chrome.tabs.query({}))

  const popupShell = popupPage.locator(".popup-shell")
  await popupShell.screenshot({ path: path.join(artifactDirectory, "popup-original.png") })

  await popupPage.locator('[role="radio"]').nth(1).click()
  await popupPage.locator('[role="radio"]').nth(1).waitFor({ state: "visible" })
  await popupPage.waitForFunction(
    () => document.querySelectorAll('[role="radio"]')[1]?.getAttribute("aria-checked") === "true",
  )
  await contentPage
    .locator(".read-frog-translated-content-wrapper")
    .first()
    .waitFor({ state: "attached", timeout: 20_000 })
  try {
    await contentPage.waitForFunction(
      () =>
        document.querySelectorAll(".read-frog-spinner").length === 0 &&
        Array.from(document.querySelectorAll(".read-frog-translated-content-wrapper")).some(
          (wrapper) => /[\u3400-\u9fff]/.test(wrapper.textContent ?? ""),
        ),
      undefined,
      { timeout: 40_000 },
    )
  } catch (error) {
    const pageState = await contentPage.evaluate(() => ({
      wrappers: Array.from(document.querySelectorAll(".read-frog-translated-content-wrapper")).map(
        (wrapper) => wrapper.textContent,
      ),
      spinnerCount: document.querySelectorAll(".read-frog-spinner").length,
      readingControl: document.querySelector("[data-wang-reading-control]")?.shadowRoot
        ?.textContent,
    }))
    const storedConfig = await popupPage.evaluate(
      async () => (await chrome.storage.local.get("config")).config,
    )
    throw new Error(
      `Bilingual translation did not finish: ${JSON.stringify({ pageState, modeStates, translationRequestCount, translationRequests, contentDiagnostics, translateConfig: storedConfig?.translate })}`,
      { cause: error },
    )
  }
  const bilingualWrapperCount = await contentPage
    .locator(".read-frog-translated-content-wrapper")
    .count()
  const requestCountAfterInitialTranslation = translationRequestCount
  await popupShell.screenshot({ path: path.join(artifactDirectory, "popup-bilingual.png") })
  await contentPage.screenshot({
    path: path.join(artifactDirectory, "fixture-page-bilingual.png"),
    fullPage: true,
  })

  await popupPage.locator('[role="radio"]').nth(2).click()
  await popupPage.waitForFunction(
    () => document.querySelectorAll('[role="radio"]')[2]?.getAttribute("aria-checked") === "true",
  )
  await contentPage.waitForFunction(
    () =>
      document.querySelectorAll(".read-frog-spinner").length === 0 &&
      document.querySelectorAll("[data-read-frog-translation-only]").length > 0,
    undefined,
    { timeout: 20_000 },
  )
  const translationOnlyAnchorCount = await contentPage
    .locator("[data-read-frog-translation-only]")
    .count()
  const requestCountAfterTranslationOnly = translationRequestCount
  if (requestCountAfterTranslationOnly !== requestCountAfterInitialTranslation) {
    throw new Error(
      `Switching to translation-only unexpectedly made a new provider request: ${JSON.stringify({ requestCountAfterInitialTranslation, requestCountAfterTranslationOnly, translationRequests })}`,
    )
  }
  await popupShell.screenshot({ path: path.join(artifactDirectory, "popup-translation.png") })

  await popupPage.locator('[role="radio"]').nth(1).click()
  await popupPage.waitForFunction(
    () => document.querySelectorAll('[role="radio"]')[1]?.getAttribute("aria-checked") === "true",
  )
  await contentPage.waitForFunction(
    () =>
      document.querySelectorAll(".read-frog-spinner").length === 0 &&
      document.querySelectorAll(
        '.read-frog-translated-content-wrapper[data-read-frog-translation-mode="bilingual"]',
      ).length > 0 &&
      document.querySelectorAll("[data-read-frog-translation-only]").length === 0,
    undefined,
    { timeout: 20_000 },
  )
  const requestCountAfterBilingualRestore = translationRequestCount
  if (requestCountAfterBilingualRestore !== requestCountAfterInitialTranslation) {
    throw new Error("Switching back to bilingual unexpectedly made a new provider request")
  }

  await popupPage.locator('[role="radio"]').nth(0).click()
  await popupPage.waitForFunction(
    () => document.querySelectorAll('[role="radio"]')[0]?.getAttribute("aria-checked") === "true",
  )
  await contentPage.waitForFunction(
    () => document.querySelectorAll(".read-frog-translated-content-wrapper").length === 0,
    undefined,
    { timeout: 10_000 },
  )
  const restoredWrapperCount = await contentPage
    .locator(".read-frog-translated-content-wrapper")
    .count()
  await contentPage.screenshot({
    path: path.join(artifactDirectory, "fixture-page-restored.png"),
    fullPage: true,
  })

  process.stdout.write(
    `${JSON.stringify(
      {
        extensionId,
        manifest: {
          name: manifest.name,
          version: manifest.version,
          manifestVersion: manifest.manifest_version,
        },
        serviceWorker: worker.url(),
        fixtureUrl,
        tabCount: tabs.length,
        modes,
        modeStates,
        bilingualWrapperCount,
        translationOnlyAnchorCount,
        restoredWrapperCount,
        requestCountAfterInitialTranslation,
        requestCountAfterTranslationOnly,
        requestCountAfterBilingualRestore,
        inputTranslationValue,
        inputScreenshot,
        selectionScreenshot,
        popupScreenshot: path.join(artifactDirectory, "popup-original.png"),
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
