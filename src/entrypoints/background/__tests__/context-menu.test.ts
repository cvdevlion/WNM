import type { Config } from "@/types/config/config"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { browser, storage } from "#imports"
import { i18n } from "@/utils/i18n"

const sendMessageMock = vi.fn<(...args: any[]) => any>()
const ensureInitializedConfigMock = vi.fn<(...args: any[]) => any>()
const storageSetItemMock = vi.fn<(...args: any[]) => any>()
const clickListeners: Array<(info: any, tab?: any) => Promise<void> | void> = []
const storageWatchListeners: Array<(config: Config) => Promise<void> | void> = []

vi.mock("@/utils/message", () => ({ sendMessage: sendMessageMock }))
vi.mock("../config", () => ({ ensureInitializedConfig: ensureInitializedConfigMock }))

function createConfig(
  enabled: boolean,
  targetCode: "cmn" | "eng" = "cmn",
  shortcut = "Alt+E",
): Config {
  return {
    contextMenu: { enabled },
    language: { targetCode },
    translate: { page: { autoTranslatePatterns: [], shortcut } },
    selectionToolbar: {
      enabled: true,
      features: { translate: { enabled: true } },
    },
    uiLanguage: "zh-CN",
  } as unknown as Config
}

describe("background context menu", () => {
  beforeEach(() => {
    clickListeners.length = 0
    storageWatchListeners.length = 0
    vi.clearAllMocks()

    browser.contextMenus.create = vi.fn<(...args: any[]) => any>()
    browser.contextMenus.removeAll = vi.fn<(...args: any[]) => any>().mockResolvedValue(undefined)
    browser.contextMenus.update = vi.fn<(...args: any[]) => any>().mockResolvedValue(undefined)
    browser.contextMenus.onClicked.addListener = vi.fn<(...args: any[]) => any>((listener) => {
      clickListeners.push(listener as (info: any, tab?: any) => Promise<void> | void)
    })
    browser.tabs.query = vi.fn<(...args: any[]) => any>().mockResolvedValue([{ id: 1 }])
    browser.tabs.onActivated.addListener = vi.fn<(...args: any[]) => any>()
    browser.tabs.onUpdated.addListener = vi.fn<(...args: any[]) => any>()
    browser.storage.session.onChanged.addListener = vi.fn<(...args: any[]) => any>()
    storage.watch = vi.fn<(...args: any[]) => any>((_key, listener) => {
      storageWatchListeners.push(listener as (config: Config) => Promise<void> | void)
    })
    storage.getItem = vi.fn<(...args: any[]) => any>().mockResolvedValue({ enabled: true })
    storage.setItem = storageSetItemMock.mockResolvedValue(undefined)

    i18n.t = vi.fn<(...args: any[]) => any>((key: string, substitutions?: string[]) => {
      if (key === "contextMenu.translate") return `翻译为${substitutions?.[0]}`
      if (key === "contextMenu.withShortcut") {
        return `${substitutions?.[0]}（${substitutions?.[1]}）`
      }
      return (
        {
          "contextMenu.showOriginal": "显示原文",
          "languages.cmn": "简体中文",
          "languages.eng": "英语",
        }[key] ?? key
      )
    }) as typeof i18n.t
  })

  it("creates one direct page action plus the selection-only action when enabled", async () => {
    ensureInitializedConfigMock.mockResolvedValue(createConfig(true))
    const { initializeContextMenu, MENU_ID_TRANSLATE } = await import("../context-menu")

    await initializeContextMenu()

    expect(browser.contextMenus.removeAll).toHaveBeenCalledOnce()
    expect(browser.contextMenus.create).toHaveBeenCalledTimes(2)
    expect(browser.contextMenus.create).toHaveBeenCalledWith({
      id: MENU_ID_TRANSLATE,
      title: "翻译为简体中文（Alt+E）",
      contexts: ["page"],
    })
    expect(browser.contextMenus.update).toHaveBeenCalledWith(MENU_ID_TRANSLATE, {
      title: "显示原文（Alt+E）",
    })
  }, 15_000)

  it("refreshes the menu title when the target language changes", async () => {
    ensureInitializedConfigMock.mockResolvedValue(createConfig(true))
    const { registerContextMenuListeners, MENU_ID_TRANSLATE } = await import("../context-menu")
    registerContextMenuListeners()

    await storageWatchListeners[0]?.(createConfig(true, "eng"))

    expect(browser.contextMenus.create).toHaveBeenCalledWith({
      id: MENU_ID_TRANSLATE,
      title: "翻译为英语（Alt+E）",
      contexts: ["page"],
    })
  })

  it("omits the shortcut suffix when page translation has no shortcut", async () => {
    ensureInitializedConfigMock.mockResolvedValue(createConfig(true, "cmn", ""))
    const { initializeContextMenu, MENU_ID_TRANSLATE } = await import("../context-menu")

    await initializeContextMenu()

    expect(browser.contextMenus.create).toHaveBeenCalledWith({
      id: MENU_ID_TRANSLATE,
      title: "翻译为简体中文",
      contexts: ["page"],
    })
    expect(browser.contextMenus.update).toHaveBeenCalledWith(MENU_ID_TRANSLATE, {
      title: "显示原文",
    })
  })

  it("removes the entry without recreating it when disabled", async () => {
    ensureInitializedConfigMock.mockResolvedValue(createConfig(false))
    const { initializeContextMenu } = await import("../context-menu")

    await initializeContextMenu()

    expect(browser.contextMenus.removeAll).toHaveBeenCalledOnce()
    expect(browser.contextMenus.create).not.toHaveBeenCalled()
    expect(browser.contextMenus.update).not.toHaveBeenCalled()
  })

  it("restores the original page when the translated-page entry is clicked", async () => {
    ensureInitializedConfigMock.mockResolvedValue(createConfig(true))
    const { MENU_ID_TRANSLATE, registerContextMenuListeners } = await import("../context-menu")
    registerContextMenuListeners()

    await clickListeners[0]?.(
      { menuItemId: MENU_ID_TRANSLATE },
      { id: 5, url: "https://example.com/articles/1" },
    )

    expect(storageSetItemMock).toHaveBeenCalledWith("session:translationState.5", {
      enabled: false,
      userDisabled: true,
      origin: "https://example.com",
    })
    expect(sendMessageMock).toHaveBeenCalledWith(
      "askManagerToTogglePageTranslation",
      { enabled: false, analyticsContext: undefined },
      5,
    )
  })

  it("starts page translation from the right-click entry", async () => {
    ensureInitializedConfigMock.mockResolvedValue(createConfig(true))
    storage.getItem = vi.fn<(...args: any[]) => any>().mockResolvedValue({ enabled: false })
    const { MENU_ID_TRANSLATE, registerContextMenuListeners } = await import("../context-menu")
    registerContextMenuListeners()

    await clickListeners[0]?.(
      { menuItemId: MENU_ID_TRANSLATE },
      { id: 7, url: "https://example.com/articles/2" },
    )

    expect(sendMessageMock).toHaveBeenCalledWith(
      "askManagerToTogglePageTranslation",
      { enabled: true, analyticsContext: expect.any(Object) },
      7,
    )
    expect(browser.contextMenus.update).toHaveBeenCalledWith(MENU_ID_TRANSLATE, {
      title: "显示原文（Alt+E）",
    })
  })

  it("opens selection translation from the selected-text right-click entry", async () => {
    ensureInitializedConfigMock.mockResolvedValue(createConfig(true))
    const { MENU_ID_TRANSLATE_SELECTION, registerContextMenuListeners } =
      await import("../context-menu")
    registerContextMenuListeners()

    await clickListeners[0]?.(
      {
        menuItemId: MENU_ID_TRANSLATE_SELECTION,
        selectionText: "A selected paragraph",
      },
      { id: 8, url: "https://example.com/articles/2" },
    )

    expect(sendMessageMock).toHaveBeenCalledWith(
      "openSelectionTranslationFromContextMenu",
      { selectionText: "A selected paragraph" },
      8,
    )
  })
})
