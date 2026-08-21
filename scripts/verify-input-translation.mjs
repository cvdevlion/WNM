import { mkdir, rm } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "input-translation")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(profileRoot, `input-translation-${Date.now()}`)

if (!profileDirectory.startsWith(`${profileRoot}${path.sep}`)) {
  throw new Error("Refusing to use a profile outside the project temp directory")
}

const sourceText = "Please send the revised document tomorrow."
const translatedText = "请明天发送修改后的文档。"
const fixtureHtml = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Input translation fixture</title></head>
  <body style="margin:0;background:#f4efe4;color:#18312f;font:18px/1.6 system-ui">
    <main style="width:min(720px,calc(100% - 48px));margin:80px auto;padding:48px;background:#fffaf0;border:1px solid #d9ccb7;border-radius:24px">
      <label for="message" style="display:block;margin-bottom:12px;font-weight:700">Message</label>
      <textarea id="message" style="box-sizing:border-box;width:100%;min-height:150px;padding:18px;border:1px solid #ad9f89;border-radius:14px;font:inherit"></textarea>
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
    viewport: { width: 1200, height: 800 },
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
      body: JSON.stringify([[translatedText]]),
    })
  })

  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 20_000 }))
  const extensionId = new URL(worker.url()).host
  const settingsPage = await context.newPage()
  await settingsPage.goto(`chrome-extension://${extensionId}/popup.html`, {
    waitUntil: "domcontentloaded",
  })
  await settingsPage.locator(".popup-shell").waitFor({ state: "visible", timeout: 15_000 })
  await settingsPage.waitForFunction(
    async () => Boolean((await chrome.storage.local.get("config")).config),
    undefined,
    { timeout: 30_000 },
  )
  const direction = await settingsPage.evaluate(async () => {
    const stored = await chrome.storage.local.get("config")
    const config = stored.config
    config.uiLanguage = "zh-CN"
    config.language = { ...config.language, sourceCode: "auto", targetCode: "cmn" }
    config.inputTranslation = {
      ...config.inputTranslation,
      enabled: true,
      providerId: "google-translate-default",
    }
    await chrome.storage.local.set({ config })
    return {
      fromLang: config.inputTranslation.fromLang,
      toLang: config.inputTranslation.toLang,
    }
  })

  if (direction.fromLang !== "sourceCode" || direction.toLang !== "targetCode") {
    throw new Error(`Unexpected default input direction: ${JSON.stringify(direction)}`)
  }

  const page = context.pages()[0] ?? (await context.newPage())
  await page.goto(fixtureUrl, { waitUntil: "domcontentloaded" })
  await page.bringToFront()
  const textarea = page.locator("#message")
  await textarea.fill(sourceText)
  await textarea.focus()
  await page.waitForTimeout(800)
  await page.keyboard.press("Space")
  await page.keyboard.press("Space")
  await page.keyboard.press("Space")
  await textarea.waitFor({ state: "visible" })
  await page.waitForFunction(
    (expected) => document.querySelector("#message")?.value === expected,
    translatedText,
    { timeout: 20_000 },
  )

  const value = await textarea.inputValue()
  const screenshot = path.join(artifactDirectory, "input-translated.png")
  await page.screenshot({ path: screenshot, fullPage: true })
  if (requestCount < 1 || value !== translatedText) {
    throw new Error(`Input translation failed: ${JSON.stringify({ requestCount, value })}`)
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        browser: context.browser()?.version(),
        extensionId,
        direction,
        requestCount,
        translatedText: value,
        screenshot,
      },
      null,
      2,
    )}\n`,
  )
} finally {
  await context?.close()
  server.close()
  await rm(profileDirectory, { recursive: true, force: true })
}
