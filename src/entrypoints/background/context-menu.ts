import type { Browser } from "#imports"
import type { Config } from "@/types/config/config"
import { browser, storage } from "#imports"
import { CONFIG_STORAGE_KEY } from "@/utils/constants/config"
import {
  getTranslationStateKey,
  parseTabIdFromStorageKey,
  TRANSLATION_STATE_KEY_PREFIX,
} from "@/utils/constants/storage-keys"
import { i18n, initI18n } from "@/utils/i18n"
import { getLanguageName } from "@/utils/language-labels"
import { sendMessage } from "@/utils/message"
import { formatPageTranslationShortcut } from "@/utils/page-translation-shortcut"
import { ensureInitializedConfig } from "./config"
import { getPageTranslationEnabled, setPageTranslationEnabled } from "./page-translation-state"

export const MENU_ID_TRANSLATE = "wang-ningmei-translate-page"
export const MENU_ID_TRANSLATE_SELECTION = "wang-ningmei-translate-selection"

let menuUpdateChain: Promise<void> = Promise.resolve()
let lastMenuConfigSignature: string | null = null

function getMenuConfigSignature(config: Config): string {
  return JSON.stringify([
    config.contextMenu.enabled,
    config.uiLanguage,
    config.language.targetCode,
    config.translate.page.shortcut,
    config.selectionToolbar.enabled,
    config.selectionToolbar.features.translate.enabled,
  ])
}

function enqueueMenuUpdate(task: () => Promise<void>): Promise<void> {
  const next = menuUpdateChain.then(task, task)
  menuUpdateChain = next.catch(() => {})
  return next
}

/** Register event listeners synchronously while the MV3 worker starts. */
export function registerContextMenuListeners() {
  storage.watch<Config>(`local:${CONFIG_STORAGE_KEY}`, async (newConfig) => {
    if (!newConfig) return
    const nextSignature = getMenuConfigSignature(newConfig)
    if (nextSignature === lastMenuConfigSignature) return
    await updateContextMenuItems(newConfig)
  })

  browser.tabs.onActivated.addListener(async ({ tabId }) => {
    await updateTranslateMenuTitle(tabId)
  })

  browser.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    if (changeInfo.status !== "complete") return
    // Background tabs must not overwrite the active tab's global context menu state.
    if (!tab.active) return
    await updateTranslateMenuTitle(tabId)
  })

  browser.storage.session.onChanged.addListener(async (changes) => {
    for (const [key, change] of Object.entries(changes)) {
      if (!key.startsWith(TRANSLATION_STATE_KEY_PREFIX.replace("session:", ""))) continue

      const tabId = parseTabIdFromStorageKey(key)
      if (Number.isNaN(tabId)) continue

      const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true })
      if (activeTab?.id !== tabId) continue

      const newValue = change.newValue as { enabled: boolean } | undefined
      await updateTranslateMenuTitle(tabId, newValue?.enabled)
    }
  })

  browser.contextMenus.onClicked.addListener(handleContextMenuClick)
}

export async function initializeContextMenu() {
  const config = await ensureInitializedConfig()
  if (config) await updateContextMenuItems(config)
}

async function updateContextMenuItems(config: Config) {
  await enqueueMenuUpdate(async () => {
    lastMenuConfigSignature = getMenuConfigSignature(config)
    await initI18n(config.uiLanguage)
    await browser.contextMenus.removeAll()
    if (!config.contextMenu.enabled) return

    browser.contextMenus.create({
      id: MENU_ID_TRANSLATE,
      title: getTranslateMenuTitle(config),
      contexts: ["page"],
    })
    if (config.selectionToolbar.enabled && config.selectionToolbar.features.translate.enabled) {
      browser.contextMenus.create({
        id: MENU_ID_TRANSLATE_SELECTION,
        title: i18n.t("contextMenu.translateSelection"),
        contexts: ["selection"],
      })
    }

    const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true })
    if (activeTab?.id) {
      await updateTranslateMenuTitle(activeTab.id)
    }
  })
}

async function updateTranslateMenuTitle(tabId: number, enabled?: boolean) {
  const config = await ensureInitializedConfig()
  if (!config?.contextMenu.enabled) return
  await initI18n(config.uiLanguage)

  try {
    const isTranslated =
      enabled ??
      (await storage.getItem<{ enabled: boolean }>(getTranslationStateKey(tabId)))?.enabled ??
      false

    await browser.contextMenus.update(MENU_ID_TRANSLATE, {
      title: isTranslated
        ? getContextMenuTitleWithShortcut(i18n.t("contextMenu.showOriginal"), config)
        : getTranslateMenuTitle(config),
    })
  } catch {
    // The menu can disappear while configuration is being updated.
  }
}

function getTranslateMenuTitle(config: Config) {
  return getContextMenuTitleWithShortcut(
    i18n.t("contextMenu.translate", [getLanguageName(config.language.targetCode)]),
    config,
  )
}

function getContextMenuTitleWithShortcut(title: string, config: Config) {
  const shortcut = formatPageTranslationShortcut(config.translate.page.shortcut)
  return shortcut ? i18n.t("contextMenu.withShortcut", [title, shortcut]) : title
}

async function handleContextMenuClick(
  info: Browser.contextMenus.OnClickData,
  tab?: Browser.tabs.Tab,
) {
  if (!tab?.id) return

  if (info.menuItemId === MENU_ID_TRANSLATE_SELECTION) {
    void sendMessage(
      "openSelectionTranslationFromContextMenu",
      { selectionText: info.selectionText ?? "" },
      tab.id,
    )
    return
  }

  if (info.menuItemId !== MENU_ID_TRANSLATE) return

  const isCurrentlyTranslated = await getPageTranslationEnabled(tab.id)
  const enabled = !isCurrentlyTranslated

  if (!enabled) {
    await setPageTranslationEnabled(tab.id, false, tab.url, true)
    void sendMessage("notifyTranslationStateChanged", { enabled: false }, tab.id)
  }

  void sendMessage("askManagerToTogglePageTranslation", { enabled }, tab.id)

  await updateTranslateMenuTitle(tab.id, enabled)
}
