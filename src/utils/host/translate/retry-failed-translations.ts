import type { Config } from "@/types/config/config"
import { getLocalConfig } from "@/utils/config/storage"
import { getRandomUUID } from "@/utils/crypto-polyfill"
import {
  translateNodesBilingualMode,
  translateNodeTranslationOnlyMode,
} from "./node-manipulation"
import {
  getFailedTranslationUnitIds,
  takeFailedTranslationUnit,
} from "./failed-translation-registry"
import {
  discardFailedTranslationUnit,
  resolveFailedTranslationUnit,
} from "./translation-progress"

function isRetryableNode(node: ChildNode): boolean {
  return node.isConnected && node.ownerDocument === document
}

async function retryFailure(id: string, config: Config): Promise<boolean> {
  const entry = takeFailedTranslationUnit(id)
  if (!entry) return false

  const nodes = entry.nodes.filter(isRetryableNode)
  if (nodes.length === 0) {
    discardFailedTranslationUnit()
    return false
  }
  resolveFailedTranslationUnit()

  const walkId = getRandomUUID()
  if (config.translate.mode === "translationOnly") {
    await translateNodeTranslationOnlyMode(nodes, walkId, config)
  } else {
    await translateNodesBilingualMode(nodes, walkId, config)
  }
  return true
}

export async function retryFailedTranslationUnit(id: string): Promise<boolean> {
  const config = await getLocalConfig()
  if (!config) return false
  return await retryFailure(id, config)
}

export async function retryAllFailedTranslationUnits(): Promise<number> {
  const config = await getLocalConfig()
  if (!config) return 0

  const ids = getFailedTranslationUnitIds()
  const results = await Promise.allSettled(ids.map((id) => retryFailure(id, config)))
  return results.filter((result) => result.status === "fulfilled" && result.value).length
}
