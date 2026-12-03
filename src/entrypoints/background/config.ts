import type { Config } from "@/types/config/config"
import type { InitializeConfigResult } from "@/utils/config/init"
import { storage } from "#imports"
import { initializeConfig } from "@/utils/config/init"
import { CONFIG_STORAGE_KEY } from "@/utils/constants/config"

let configPromise: Promise<InitializeConfigResult> | null = null

function getOrStartInit(): Promise<InitializeConfigResult> {
  if (!configPromise) {
    configPromise = initializeConfig().catch((error) => {
      // Never permanently pin a rejected promise; allow subsequent calls to retry.
      configPromise = null
      throw error
    })
  }
  return configPromise
}

export async function ensureInitializedConfig() {
  await getOrStartInit()
  return storage.getItem<Config>(`local:${CONFIG_STORAGE_KEY}`)
}

export async function isFreshInstalledConfig() {
  return (await getOrStartInit()).isFreshInstall
}
