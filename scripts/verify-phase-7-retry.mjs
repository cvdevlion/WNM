import { mkdir, rm } from "node:fs/promises"
import { createServer } from "node:http"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "phase-7")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(
  profileRoot,
  `phase-7-retry-profile-${new Date().toISOString().replaceAll(/[:.]/g, "-")}`,
)

if (!profileDirectory.startsWith(`${profileRoot}${path.sep}`)) {
  throw new Error("Refusing to use a profile outside the project temp directory")
}

await mkdir(artifactDirectory, { recursive: true })
await mkdir(profileDirectory, { recursive: true })

const fixtureHtml = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Translation retry fixture</title></head>
  <body>
    <main style="max-width:720px;margin:60px auto;font:18px/1.7 Georgia,serif">
      <h1>A deterministic translation failure</h1>
      <p>This paragraph verifies that failed translations can be retried without translating successful content again.</p>
      <p>The browser extension should classify the provider response and keep the original page readable.</p>
    </main>
  </body>
</html>`

const server = createServer((_request, response) => {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" })
  response.end(fixtureHtml)
})
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
const address = server.address()
if (!address || typeof address === "string") throw new Error("Fixture server did not start")
const fixtureUrl = `http://127.0.0.1:${address.port}/`

let context
let deepSeekRequestCount = 0
let resolveRetryRequest
let retryShouldSucceed = false
try {
  context = await chromium.launchPersistentContext(profileDirectory, {
    executablePath: edgePath,
    headless: false,
    viewport: { width: 1280, height: 900 },
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-features=msEdgeSidebarV2",
    ],
  })

  await context.route("https://api.deepseek.com/**", async (route) => {
    deepSeekRequestCount += 1
    resolveRetryRequest?.()
    resolveRetryRequest = undefined
    if (retryShouldSucceed) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: `retry-success-${deepSeekRequestCount}`,
          object: "chat.completion",
          created: Math.floor(Date.now() / 1_000),
          model: "deepseek-v4-flash",
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: "重试后翻译成功。" },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16 },
        }),
      })
      return
    }
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ error: { message: "Invalid API key", type: "authentication_error" } }),
    })
  })

  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 20_000 }))
  const extensionId = new URL(worker.url()).host
  const controlPage = context.pages()[0] ?? (await context.newPage())
  await controlPage.goto(`chrome-extension://${extensionId}/options.html#/api-providers`, {
    waitUntil: "domcontentloaded",
  })
  await controlPage.locator(".provider-setup-guide").waitFor({ state: "visible" })

  const contentPage = await context.newPage()
  await contentPage.goto(fixtureUrl, { waitUntil: "domcontentloaded" })

  const setup = await controlPage.evaluate(
    async ({ targetUrl }) => {
      const tab = (await chrome.tabs.query({})).find((item) => item.url === targetUrl)
      if (!tab?.id) throw new Error("Could not resolve the content tab")

      const stored = await chrome.storage.local.get("config")
      const config = stored.config
      const deepSeek = config.providersConfig.find((provider) => provider.provider === "deepseek")
      if (!deepSeek) throw new Error("DeepSeek provider is missing")

      deepSeek.apiKey = "intentionally-invalid-browser-test-key"
      config.language = { ...config.language, sourceCode: "auto", targetCode: "cmn" }
      config.translate = {
        ...config.translate,
        providerId: deepSeek.id,
        mode: "bilingual",
        page: { ...config.translate.page, range: "all" },
        requestQueueConfig: { ...config.translate.requestQueueConfig, rate: 2, capacity: 2 },
        batchQueueConfig: {
          ...config.translate.batchQueueConfig,
          maxItemsPerBatch: 1,
          maxCharactersPerBatch: 240,
        },
      }
      await chrome.storage.local.set({ config })
      return { tabId: tab.id, providerId: deepSeek.id }
    },
    { targetUrl: contentPage.url() },
  )

  const popupPagePromise = context.waitForEvent("page", { timeout: 10_000 })
  const client = await context.newCDPSession(contentPage)
  await client.send("Target.createTarget", { url: "about:blank", background: true })
  const popupPage = await popupPagePromise
  await worker.evaluate((tabId) => chrome.tabs.update(tabId, { active: true }), setup.tabId)
  await popupPage.setViewportSize({ width: 430, height: 860 })
  await popupPage.goto(`chrome-extension://${extensionId}/popup.html`, {
    waitUntil: "domcontentloaded",
  })
  await popupPage.locator(".popup-shell").waitFor({ state: "visible" })
  await popupPage.locator('[role="radio"]').nth(1).click()

  try {
    await contentPage.waitForFunction(
      () => document.querySelectorAll(".read-frog-translation-error-container").length > 0,
      null,
      { timeout: 45_000 },
    )
  } catch (error) {
    const [domEvidence, storedState] = await Promise.all([
      contentPage.evaluate(() => ({
        hostInjected: window.__READ_FROG_HOST_INJECTED__ === true,
        spinners: document.querySelectorAll(".read-frog-spinner").length,
        wrappers: document.querySelectorAll(".read-frog-translated-content-wrapper").length,
        errors: document.querySelectorAll(".read-frog-translation-error-container").length,
      })),
      controlPage.evaluate(
        async ({ tabId }) => {
          const key = `translationState.${tabId}`
          const result = await chrome.storage.session.get(key)
          return result[key]
        },
        { tabId: setup.tabId },
      ),
    ])
    throw new Error(
      `Translation failure fixture did not settle: ${JSON.stringify({ domEvidence, storedState })}`,
      { cause: error },
    )
  }

  await controlPage.waitForFunction(
    async ({ tabId }) => {
      const key = `translationState.${tabId}`
      const result = await chrome.storage.session.get(key)
      const state = result[key]
      return state?.status === "partial" && state?.progress?.active === 0
    },
    { tabId: setup.tabId },
    { timeout: 45_000 },
  )

  const stateBeforeRetry = await controlPage.evaluate(
    async ({ tabId }) => {
      const result = await chrome.storage.session.get(`translationState.${tabId}`)
      return result[`translationState.${tabId}`]
    },
    { tabId: setup.tabId },
  )

  if (stateBeforeRetry?.status !== "partial" || stateBeforeRetry?.progress?.failed < 1) {
    throw new Error(
      `Expected a partial failure state, received ${JSON.stringify(stateBeforeRetry)}`,
    )
  }

  const retryButton = popupPage.locator(".translation-retry-button")
  await retryButton.waitFor({ state: "visible" })
  const retryLabel = (await retryButton.textContent())?.trim()

  const beforeScreenshot = path.join(artifactDirectory, "popup-partial-failure.png")
  await popupPage.screenshot({ path: beforeScreenshot, fullPage: true })

  const requestCountBeforeRetry = deepSeekRequestCount
  const retryRequestObserved = new Promise((resolve) => {
    resolveRetryRequest = resolve
  })
  retryShouldSucceed = true
  await retryButton.click()
  await controlPage.waitForFunction(
    async ({ tabId, previousUpdatedAt }) => {
      const key = `translationState.${tabId}`
      const result = await chrome.storage.session.get(key)
      const state = result[key]
      return state?.updatedAt > previousUpdatedAt
    },
    {
      tabId: setup.tabId,
      previousUpdatedAt: stateBeforeRetry.updatedAt,
    },
    { timeout: 45_000 },
  )

  let retryRequestTimeout
  try {
    await Promise.race([
      retryRequestObserved,
      new Promise((_, reject) => {
        retryRequestTimeout = setTimeout(
          () => reject(new Error("Retry did not produce a new provider request")),
          45_000,
        )
      }),
    ])
  } finally {
    clearTimeout(retryRequestTimeout)
  }

  await popupPage.locator('.translation-console[data-status="completed"]').waitFor({
    state: "visible",
    timeout: 45_000,
  })
  const stateAfterRetry = await controlPage.evaluate(
    async ({ tabId }) => {
      const key = `translationState.${tabId}`
      const result = await chrome.storage.session.get(key)
      return result[key]
    },
    { tabId: setup.tabId },
  )

  const afterScreenshot = path.join(artifactDirectory, "popup-after-successful-retry.png")
  await popupPage.screenshot({ path: afterScreenshot, fullPage: true })

  const pageErrorContainers = await contentPage
    .locator(".read-frog-translation-error-container")
    .count()
  const retryProducedNewAttempt =
    deepSeekRequestCount > requestCountBeforeRetry &&
    stateAfterRetry.updatedAt > stateBeforeRetry.updatedAt
  const retryRecovered =
    stateAfterRetry.status === "completed" &&
    stateAfterRetry.progress?.failed === 0 &&
    stateAfterRetry.error === undefined &&
    pageErrorContainers === 0
  if (!retryProducedNewAttempt || !retryRecovered) {
    throw new Error(
      `Failed retry did not recover cleanly: ${JSON.stringify({ stateAfterRetry, pageErrorContainers, requestCountBeforeRetry, deepSeekRequestCount })}`,
    )
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        browser: context.browser()?.version(),
        extensionId,
        serviceWorker: worker.url(),
        targetUrl: contentPage.url(),
        providerId: setup.providerId,
        pageErrorContainers,
        retryLabel,
        requestCountBeforeRetry,
        requestCountAfterRetry: deepSeekRequestCount,
        before: stateBeforeRetry,
        after: stateAfterRetry,
        retryProducedNewAttempt,
        retryRecovered,
        screenshots: [beforeScreenshot, afterScreenshot],
      },
      null,
      2,
    )}\n`,
  )
} finally {
  await context?.close()
  server.closeIdleConnections?.()
  server.closeAllConnections?.()
  await new Promise((resolve) => server.close(resolve))
  await rm(profileDirectory, { recursive: true, force: true })
}
