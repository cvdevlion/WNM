import { mkdir, rm } from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "phase-4")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(
  profileRoot,
  `context-menu-profile-${new Date().toISOString().replaceAll(/[:.]/g, "-")}`,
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

  await page.goto(`chrome-extension://${extensionId}/options.html#/preference`, {
    waitUntil: "domcontentloaded",
  })
  await page.getByRole("heading", { name: "偏好设置" }).waitFor({ state: "visible" })

  const settingTitle = page.getByText("启用右键翻译", { exact: true })
  const settingCard = settingTitle.locator(
    "xpath=ancestor::*[contains(concat(' ', normalize-space(@class), ' '), ' options-config-item ')][1]",
  )
  const settingSwitch = settingCard.getByRole("switch")
  const defaultEnabled = await settingSwitch.isChecked()

  const manifest = await page.evaluate(() => chrome.runtime.getManifest())

  await settingSwitch.click()
  await page.waitForFunction(async () => {
    const { config } = await chrome.storage.local.get("config")
    return config?.contextMenu?.enabled === false
  })
  const disabledPersisted = await page.evaluate(async () => {
    const { config } = await chrome.storage.local.get("config")
    return config?.contextMenu?.enabled === false
  })

  await settingSwitch.click()
  await page.waitForFunction(async () => {
    const { config } = await chrome.storage.local.get("config")
    return config?.contextMenu?.enabled === true
  })
  const enabledPersisted = await page.evaluate(async () => {
    const { config } = await chrome.storage.local.get("config")
    return config?.contextMenu?.enabled === true
  })

  const screenshotPath = path.join(artifactDirectory, "context-menu-setting.png")
  await page.screenshot({ path: screenshotPath, fullPage: true })

  process.stdout.write(
    `${JSON.stringify(
      {
        extensionId,
        serviceWorker: worker.url(),
        contextMenusPermission: manifest.permissions?.includes("contextMenus") ?? false,
        defaultEnabled,
        disabledPersisted,
        enabledPersisted,
        screenshot: screenshotPath,
      },
      null,
      2,
    )}\n`,
  )
} finally {
  await context?.close()
  await rm(profileDirectory, { recursive: true, force: true })
}
