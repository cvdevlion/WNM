import { mkdir, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import { chromium } from "playwright-core"

const workspaceRoot = process.cwd()
const extensionPath = path.join(workspaceRoot, ".output", "edge-mv3")
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
const artifactDirectory = path.join(workspaceRoot, "artifacts", "real-site-compatibility")
const profileRoot = path.join(workspaceRoot, ".tmp")
const profileDirectory = path.join(
  profileRoot,
  `real-sites-profile-${new Date().toISOString().replaceAll(/[:.]/g, "-")}`,
)

const allSites = [
  {
    id: "mdn-html-reference",
    url: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference",
  },
  {
    id: "github-docs-onboarding",
    url: "https://docs.github.com/en/get-started/onboarding/getting-started-with-your-github-account",
  },
  {
    id: "wikipedia-machine-translation",
    url: "https://en.wikipedia.org/wiki/Machine_translation",
  },
]
const requestedSiteIds = new Set(
  (process.env.REAL_SITE_IDS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
)
const sites = requestedSiteIds.size
  ? allSites.filter((site) => requestedSiteIds.has(site.id))
  : allSites
const requestedBatchItems = Number.parseInt(process.env.REAL_SITE_BATCH_ITEMS ?? "4", 10)
const maxItemsPerBatch = Number.isFinite(requestedBatchItems)
  ? Math.min(20, Math.max(1, requestedBatchItems))
  : 4

if (!profileDirectory.startsWith(`${profileRoot}${path.sep}`)) {
  throw new Error("Refusing to use a profile outside the project temp directory")
}

await mkdir(artifactDirectory, { recursive: true })
await mkdir(profileDirectory, { recursive: true })

function normalizeSamples(samples) {
  return samples.map((sample) => sample.replaceAll(/\s+/g, " ").trim()).filter(Boolean)
}

async function captureProtectedContent(page) {
  return await page.evaluate(() => ({
    code: [...document.querySelectorAll("pre, code")]
      .slice(0, 12)
      .map((element) => element.textContent ?? ""),
    controls: [...document.querySelectorAll("input, textarea, select, [contenteditable='true']")]
      .slice(0, 12)
      .map((element) => {
        if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
          return `${element.tagName}:${element.value}:${element.placeholder}`
        }
        if (element instanceof HTMLSelectElement) {
          return `${element.tagName}:${element.value}`
        }
        return `${element.tagName}:${element.textContent ?? ""}`
      }),
  }))
}

async function scrollDocument(page) {
  await page.evaluate(async () => {
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    const steps = Math.max(
      1,
      Math.min(12, Math.ceil(maxScroll / Math.max(600, window.innerHeight))),
    )
    for (let step = 1; step <= steps; step += 1) {
      window.scrollTo({ top: (maxScroll * step) / steps, behavior: "instant" })
      await new Promise((resolve) => setTimeout(resolve, 140))
    }
    window.scrollTo({ top: 0, behavior: "instant" })
  })
}

let context
let totalTranslationRequests = 0
const results = []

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
    totalTranslationRequests += 1
    const payload = route.request().postDataJSON()
    const requestTexts = payload?.[0]?.[0]
    const responseCount = Array.isArray(requestTexts) ? requestTexts.length : 1
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        Array.from(
          { length: responseCount },
          () => "这是用于真实网站兼容性测试的确定性译文。",
        ),
      ]),
    })
  })

  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker", { timeout: 30_000 }))
  const extensionId = new URL(worker.url()).host
  const controlPage = context.pages()[0] ?? (await context.newPage())
  await controlPage.goto(`chrome-extension://${extensionId}/popup.html`, {
    waitUntil: "domcontentloaded",
  })
  await controlPage.locator(".popup-shell").waitFor({ state: "visible" })

  await controlPage.evaluate(async ({ batchItems }) => {
    const stored = await chrome.storage.local.get("config")
    const config = stored.config
    config.language = { ...config.language, sourceCode: "auto", targetCode: "cmn" }
    config.translate = {
      ...config.translate,
      providerId: "google-translate-default",
      mode: "bilingual",
      readingControl: { enabled: false },
      page: {
        ...config.translate.page,
        range: "all",
        enableTargetLanguageSkip: false,
      },
      requestQueueConfig: { rate: 12, capacity: 20 },
      batchQueueConfig: { maxItemsPerBatch: batchItems, maxCharactersPerBatch: 1000 },
    }
    await chrome.storage.local.set({ config })
  }, { batchItems: maxItemsPerBatch })

  for (const site of sites) {
    const page = await context.newPage()
    const siteResult = { id: site.id, requestedUrl: site.url }
    const requestCountBefore = totalTranslationRequests

    try {
      await page.goto(site.url, { waitUntil: "domcontentloaded", timeout: 60_000 })
      await page.waitForTimeout(1_000)

      const finalUrl = page.url()
      const protectedBefore = await captureProtectedContent(page)
      const layoutBefore = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        scrollHeight: document.documentElement.scrollHeight,
      }))

      const setup = await controlPage.evaluate(
        async ({ targetUrl }) => {
          const tab = (await chrome.tabs.query({})).find((candidate) => candidate.url === targetUrl)
          if (!tab?.id) throw new Error(`Could not resolve content tab for ${targetUrl}`)

          let sent = false
          for (let attempt = 0; attempt < 25 && !sent; attempt += 1) {
            try {
              await chrome.tabs.sendMessage(tab.id, {
                id: Date.now(),
                type: "askManagerToTogglePageTranslation",
                data: { enabled: true },
                timestamp: Date.now(),
              })
              sent = true
            } catch {
              await new Promise((resolve) => setTimeout(resolve, 160))
            }
          }
          if (!sent) throw new Error("Content translation manager did not become ready")
          return { tabId: tab.id }
        },
        { targetUrl: finalUrl },
      )

      const startedAt = performance.now()
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll(".read-frog-translated-content-wrapper")].some((element) =>
            /[\u3400-\u9fff]/.test(element.textContent ?? ""),
          ),
        undefined,
        { timeout: 60_000 },
      )
      const firstTranslationMs = Math.round(performance.now() - startedAt)

      await scrollDocument(page)
      await page.waitForFunction(
        () =>
          document.querySelectorAll(".read-frog-translated-content-wrapper").length > 0 &&
          document.querySelectorAll(".read-frog-spinner").length === 0,
        undefined,
        { timeout: 90_000 },
      )
      await page.waitForTimeout(800)
      const fullPassMs = Math.round(performance.now() - startedAt)

      const protectedAfter = await captureProtectedContent(page)
      const domEvidence = await page.evaluate(() => {
        const wrappers = [...document.querySelectorAll(".read-frog-translated-content-wrapper")]
        const viewportWidth = document.documentElement.clientWidth
        const overflowingElements = [...document.querySelectorAll("body *")]
          .map((element) => {
            const rect = element.getBoundingClientRect()
            return {
              element,
              overflow: Math.max(0, rect.right - viewportWidth),
              right: Math.round(rect.right),
              width: Math.round(rect.width),
            }
          })
          .filter((item) => item.overflow > 8 && item.width > 0)
          .sort((a, b) => b.overflow - a.overflow)
          .slice(0, 12)
          .map(({ element, right, width }) => ({
            tag: element.tagName.toLowerCase(),
            id: element.id,
            classes: [...element.classList].slice(0, 6),
            right,
            width,
            text: (element.textContent ?? "").replaceAll(/\s+/g, " ").trim().slice(0, 140),
            containsTranslation: Boolean(
              element.querySelector(".read-frog-translated-content-wrapper"),
            ),
          }))
        return {
          title: document.title,
          wrapperCount: wrappers.length,
          translatedWrapperCount: wrappers.filter((element) =>
            /[\u3400-\u9fff]/.test(element.textContent ?? ""),
          ).length,
          spinnerCount: document.querySelectorAll(".read-frog-spinner").length,
          errorCount: document.querySelectorAll(".read-frog-translation-error-container").length,
          nestedWrapperCount: wrappers.filter((wrapper) =>
            wrapper.parentElement?.closest(".read-frog-translated-content-wrapper"),
          ).length,
          wrapperInProtectedContentCount: wrappers.filter((wrapper) =>
            wrapper.closest("pre, code, input, textarea, select, [contenteditable='true']"),
          ).length,
          clientWidth: document.documentElement.clientWidth,
          scrollWidth: document.documentElement.scrollWidth,
          scrollHeight: document.documentElement.scrollHeight,
          overflowingElements,
        }
      })

      const screenshot = path.join(artifactDirectory, `${site.id}-translated.png`)
      let screenshotMode = "full-page"
      try {
        await page.screenshot({ path: screenshot, fullPage: true })
      } catch {
        screenshotMode = "viewport-fallback"
        await page.screenshot({ path: screenshot, fullPage: false })
      }

      await controlPage.evaluate(async ({ tabId }) => {
        await chrome.tabs.sendMessage(tabId, {
          id: Date.now(),
          type: "askManagerToTogglePageTranslation",
          data: { enabled: false },
          timestamp: Date.now(),
        })
      }, setup)
      await page.waitForFunction(
        () => document.querySelectorAll(".read-frog-translated-content-wrapper").length === 0,
        undefined,
        { timeout: 30_000 },
      )

      const protectedRestored = await captureProtectedContent(page)
      const restoredWrapperCount = await page
        .locator(".read-frog-translated-content-wrapper")
        .count()
      const codePreserved =
        JSON.stringify(normalizeSamples(protectedBefore.code)) ===
          JSON.stringify(normalizeSamples(protectedAfter.code)) &&
        JSON.stringify(normalizeSamples(protectedBefore.code)) ===
          JSON.stringify(normalizeSamples(protectedRestored.code))
      const controlsPreserved =
        JSON.stringify(normalizeSamples(protectedBefore.controls)) ===
          JSON.stringify(normalizeSamples(protectedAfter.controls)) &&
        JSON.stringify(normalizeSamples(protectedBefore.controls)) ===
          JSON.stringify(normalizeSamples(protectedRestored.controls))
      const introducedHorizontalOverflow =
        layoutBefore.scrollWidth <= layoutBefore.clientWidth + 2 &&
        domEvidence.scrollWidth > domEvidence.clientWidth + 2

      Object.assign(siteResult, {
        status: "passed",
        finalUrl,
        firstTranslationMs,
        fullPassMs,
        translationRequests: totalTranslationRequests - requestCountBefore,
        ...domEvidence,
        introducedHorizontalOverflow,
        codePreserved,
        controlsPreserved,
        restoredWrapperCount,
        screenshot,
        screenshotMode,
      })

      if (
        domEvidence.wrapperCount === 0 ||
        domEvidence.translatedWrapperCount === 0 ||
        domEvidence.spinnerCount !== 0 ||
        domEvidence.errorCount !== 0 ||
        domEvidence.nestedWrapperCount !== 0 ||
        domEvidence.wrapperInProtectedContentCount !== 0 ||
        introducedHorizontalOverflow ||
        !codePreserved ||
        !controlsPreserved ||
        restoredWrapperCount !== 0
      ) {
        siteResult.status = "failed"
        siteResult.failure = "Compatibility assertions failed"
      }
    } catch (error) {
      Object.assign(siteResult, {
        status: "failed",
        finalUrl: page.url(),
        failure: error instanceof Error ? error.message : String(error),
      })
    } finally {
      results.push(siteResult)
      await page.close()
    }
  }

  const report = {
    browser: context.browser()?.version(),
    extensionId,
    artifact: extensionPath,
    maxItemsPerBatch,
    totalTranslationRequests,
    passed: results.filter((result) => result.status === "passed").length,
    failed: results.filter((result) => result.status === "failed").length,
    results,
  }
  const reportPath = path.join(artifactDirectory, "report.json")
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8")
  process.stdout.write(`${JSON.stringify({ ...report, reportPath }, null, 2)}\n`)

  if (report.failed > 0) {
    throw new Error(`${report.failed} real-site compatibility checks failed`)
  }
} finally {
  await context?.close()
  await rm(profileDirectory, { recursive: true, force: true })
}
