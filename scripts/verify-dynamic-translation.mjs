import { mkdir, rm } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "dynamic-translation")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(profileRoot, `dynamic-${Date.now()}`)

if (!profileDirectory.startsWith(`${profileRoot}${path.sep}`)) {
  throw new Error("Refusing to use a profile outside the project temp directory")
}

const fixtureHtml = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Dynamic translation fixture</title></head>
  <body>
    <main id="content" style="max-width:760px;margin:48px auto;font:18px/1.7 Georgia,serif">
      <h1>Dynamic page translation</h1>
      <p id="initial">This paragraph exists when the page first loads.</p>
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
const fixtureUrl = `http://127.0.0.1:${address.port}/route-one`

let context
let requestCount = 0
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

  await context.route("https://translate-pa.googleapis.com/**", async (route) => {
    requestCount += 1
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([["这是动态页面测试生成的译文。"]]),
    })
  })

  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 20_000 }))
  const extensionId = new URL(worker.url()).host
  const page = context.pages()[0] ?? (await context.newPage())
  await page.goto(fixtureUrl, { waitUntil: "domcontentloaded" })

  const tab = await worker.evaluate(async (url) => (await chrome.tabs.query({ url }))[0], fixtureUrl)
  if (typeof tab?.id !== "number") throw new Error("Could not resolve fixture tab")

  const popup = await context.newPage()
  await popup.goto(`chrome-extension://${extensionId}/popup.html`, {
    waitUntil: "domcontentloaded",
  })
  await popup.evaluate(async (tabId) => {
    const stored = await chrome.storage.local.get("config")
    const config = stored.config
    config.language = { ...config.language, sourceCode: "auto", targetCode: "cmn" }
    config.translate = {
      ...config.translate,
      mode: "bilingual",
      page: { ...config.translate.page, range: "all" },
    }
    await chrome.storage.local.set({ config })
    await chrome.runtime.sendMessage({
      id: Date.now(),
      type: "tryToSetEnablePageTranslationByTabId",
      data: { tabId, enabled: true },
      timestamp: Date.now(),
    })
  }, tab.id)

  const translatedSelector = ".read-frog-translated-content-wrapper"
  await page.locator("#initial").locator(translatedSelector).waitFor({
    state: "attached",
    timeout: 20_000,
  })

  await page.evaluate(() => {
    const section = document.createElement("section")
    section.id = "infinite-scroll-chunk"
    section.innerHTML = '<p id="dynamic">This paragraph was appended after translation started.</p>'
    document.querySelector("#content")?.append(section)
  })
  await page.locator("#dynamic").locator(translatedSelector).waitFor({
    state: "attached",
    timeout: 20_000,
  })
  const requestCountAfterDynamicAppend = requestCount

  await page.evaluate(() => {
    history.pushState({}, "", "/route-two")
    const content = document.querySelector("#content")
    if (content) {
      content.innerHTML = `
        <h1>Second route</h1>
        <p id="spa-route">This content was rendered after a same-origin SPA route change.</p>
      `
    }
  })
  await page.locator("#spa-route").locator(translatedSelector).waitFor({
    state: "attached",
    timeout: 20_000,
  })
  const requestCountAfterSpaNavigation = requestCount
  await page.screenshot({
    path: path.join(artifactDirectory, "spa-route-translated.png"),
    fullPage: true,
  })

  await popup.evaluate(async (tabId) => {
    await chrome.runtime.sendMessage({
      id: Date.now(),
      type: "tryToSetEnablePageTranslationByTabId",
      data: { tabId, enabled: false },
      timestamp: Date.now(),
    })
  }, tab.id)
  await page.waitForFunction(
    () => document.querySelectorAll(".read-frog-translated-content-wrapper").length === 0,
    undefined,
    { timeout: 10_000 },
  )
  const requestCountAtStop = requestCount

  await page.evaluate(() => {
    const paragraph = document.createElement("p")
    paragraph.id = "after-stop"
    paragraph.textContent = "This content must remain untouched after translation stops."
    document.querySelector("#content")?.append(paragraph)
  })
  await page.waitForTimeout(1500)
  const postStopWrapperCount = await page.locator("#after-stop").locator(translatedSelector).count()
  if (postStopWrapperCount !== 0 || requestCount !== requestCountAtStop) {
    throw new Error(
      `Translation work continued after stop: ${JSON.stringify({ postStopWrapperCount, requestCountAtStop, requestCount })}`,
    )
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        extensionId,
        requestCountAfterDynamicAppend,
        requestCountAfterSpaNavigation,
        requestCountAtStop,
        requestCountAfterStop: requestCount,
        postStopWrapperCount,
        screenshot: path.join(artifactDirectory, "spa-route-translated.png"),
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
