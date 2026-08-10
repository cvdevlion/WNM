import { mkdir, rm } from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "phase-5")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(
  profileRoot,
  `provider-setup-profile-${new Date().toISOString().replaceAll(/[:.]/g, "-")}`,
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

  let mockedConnectionRequests = 0
  await context.route("https://api.deepseek.com/**", async (route) => {
    mockedConnectionRequests += 1
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "provider-setup-test",
        object: "chat.completion",
        created: Math.floor(Date.now() / 1_000),
        model: "deepseek-v4-flash",
        choices: [
          {
            index: 0,
            message: { role: "assistant", content: "你好" },
            finish_reason: "stop",
          },
        ],
        usage: { prompt_tokens: 8, completion_tokens: 2, total_tokens: 10 },
      }),
    })
  })

  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 20_000 }))
  const extensionId = new URL(worker.url()).host
  const page = context.pages()[0] ?? (await context.newPage())
  const optionsUrl = `chrome-extension://${extensionId}/options.html#/api-providers`

  await page.goto(optionsUrl, { waitUntil: "domcontentloaded" })
  await page.locator(".provider-setup-guide").waitFor({ state: "visible" })

  const providerCards = page.locator(".provider-choice-card")
  const providerCardCount = await providerCards.count()
  const deepSeekCard = providerCards.filter({ hasText: "DeepSeek" })
  await deepSeekCard.click()
  const warningPanel = page.locator('.provider-connection-panel[data-state="warning"]')
  await warningPanel.waitFor({ state: "visible" })
  const warningState = (await warningPanel.locator("strong").textContent())?.trim()

  await page.evaluate(async () => {
    const { config } = await chrome.storage.local.get("config")
    const deepSeek = config.providersConfig.find((provider) => provider.provider === "deepseek")
    deepSeek.apiKey = "browser-test-placeholder"
    await chrome.storage.local.set({ config })
  })

  await page.reload({ waitUntil: "domcontentloaded" })
  await page.locator(".provider-setup-guide").waitFor({ state: "visible" })
  const reloadedDeepSeekCard = page.locator(".provider-choice-card").filter({ hasText: "DeepSeek" })
  await reloadedDeepSeekCard.click()
  const readyPanel = page.locator('.provider-connection-panel[data-state="idle"]')
  await readyPanel.waitFor({ state: "visible" })
  const readyState = (await readyPanel.locator("strong").textContent())?.trim()
  const testButtonEnabled = await readyPanel.locator("button").isEnabled()
  await readyPanel.locator("button").click()
  const successPanel = page.locator('.provider-connection-panel[data-state="success"]')
  await successPanel.waitFor({ state: "visible" })
  const successState = (await successPanel.locator("strong").textContent())?.trim()
  const setupAction = page.locator(".provider-setup-action[data-ready]")
  await setupAction.waitFor({ state: "visible" })
  await setupAction.locator("button").click()

  await page.waitForFunction(async () => {
    const { config } = await chrome.storage.local.get("config")
    const deepSeek = config.providersConfig.find((provider) => provider.provider === "deepseek")
    return config.translate.providerId === deepSeek.id
  })

  const stored = await page.evaluate(async () => {
    const { config } = await chrome.storage.local.get("config")
    const deepSeek = config.providersConfig.find((provider) => provider.provider === "deepseek")
    return {
      activeProviderId: config.translate.providerId,
      deepSeekProviderId: deepSeek.id,
    }
  })

  const setupScreenshot = path.join(artifactDirectory, "provider-setup-guide.png")
  await page.screenshot({ path: setupScreenshot, fullPage: true })

  await page.setViewportSize({ width: 430, height: 760 })
  await page.goto(`chrome-extension://${extensionId}/popup.html`, {
    waitUntil: "domcontentloaded",
  })
  await page.locator(".provider-card").waitFor({ state: "visible" })
  const popupStatus = (await page.locator(".provider-readiness").textContent())?.trim()
  const popupScreenshot = path.join(artifactDirectory, "popup-provider-ready.png")
  await page.screenshot({ path: popupScreenshot, fullPage: true })

  process.stdout.write(
    `${JSON.stringify(
      {
        extensionId,
        serviceWorker: worker.url(),
        providerCardCount,
        warningState,
        readyState,
        testButtonEnabled,
        successState,
        mockedConnectionRequests,
        activationPersisted: stored.activeProviderId === stored.deepSeekProviderId,
        popupStatus,
        screenshots: [setupScreenshot, popupScreenshot],
      },
      null,
      2,
    )}\n`,
  )
} finally {
  await context?.close()
  await rm(profileDirectory, { recursive: true, force: true })
}
