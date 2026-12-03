import type { Browser } from "#imports"
import type { Config } from "@/types/config/config"
import { browser } from "#imports"
import { getLocalConfig } from "@/utils/config/storage"
import { DEFAULT_CONFIG } from "@/utils/constants/config"
import { removeOrShowNodeTranslation } from "@/utils/host/translate/node-manipulation"
import { sendMessage } from "@/utils/message"
import { registerNodeTranslationTriggerListeners } from "./node-translation-trigger"

/**
 * Registers node translation triggers based on the current config.
 * Returns a teardown function to remove all listeners.
 *
 * Keeps an in-memory snapshot updated via `browser.storage.local.onChanged`
 * so mouse/keyboard events never trigger storage IPC on every interaction,
 * and dynamically detaches all document listeners whenever node translation
 * is disabled in config.
 */
export function registerNodeTranslationTriggers(): () => void {
  const ac = new AbortController()
  const { signal } = ac

  let cachedConfig: Config = DEFAULT_CONFIG
  let teardownTriggerListeners: (() => void) | null = null
  let hasRequestedIframeInjection = false

  const requestIframeInjectionAfterSuccessfulTopFrameNodeTranslation = () => {
    if (hasRequestedIframeInjection || window !== window.top || signal.aborted) return

    hasRequestedIframeInjection = true
    void sendMessage("injectCurrentIframesAfterTopFrameNodeTranslation", undefined).catch(
      () => undefined,
    )
  }

  const translateNode = async (
    point: Parameters<typeof removeOrShowNodeTranslation>[0],
    config: Config,
  ) => {
    const didTranslate = await removeOrShowNodeTranslation(point, config)
    if (didTranslate) {
      requestIframeInjectionAfterSuccessfulTopFrameNodeTranslation()
    }
  }

  const syncListeners = (config: Config) => {
    if (signal.aborted) return
    cachedConfig = config

    if (config.translate.node.enabled) {
      if (!teardownTriggerListeners) {
        teardownTriggerListeners = registerNodeTranslationTriggerListeners({
          getConfig: () => (signal.aborted ? null : cachedConfig),
          onTrigger: (point, activeConfig) => {
            void translateNode(point, activeConfig)
          },
        })
      }
    } else if (teardownTriggerListeners) {
      teardownTriggerListeners()
      teardownTriggerListeners = null
    }
  }

  const refreshConfig = () => {
    void getLocalConfig()
      .then((config) => {
        if (!signal.aborted) {
          syncListeners(config ?? DEFAULT_CONFIG)
        }
      })
      .catch(() => {
        if (!signal.aborted) {
          syncListeners(DEFAULT_CONFIG)
        }
      })
  }

  const handleStorageChange = (changes: Record<string, Browser.storage.StorageChange>) => {
    if (!("config" in changes)) return
    refreshConfig()
  }

  browser.storage.local.onChanged.addListener(handleStorageChange)
  refreshConfig()

  // Teardown: abort all listeners + cancel pending timers
  return () => {
    ac.abort()
    browser.storage.local.onChanged.removeListener(handleStorageChange)
    if (teardownTriggerListeners) {
      teardownTriggerListeners()
      teardownTriggerListeners = null
    }
  }
}
