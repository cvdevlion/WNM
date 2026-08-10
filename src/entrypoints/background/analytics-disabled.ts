import type {
  PromptExperimentVariant,
  TranslationActionContext,
  TranslationConfiguredPrompt,
} from "@/types/analytics"
import { onMessage } from "@/utils/message"

/**
 * The upstream translation queue supports a remote prompt experiment. Wang Zhong
 * Wang deliberately has no analytics or remote feature-flag service, so these
 * adapters preserve the queue protocol while always selecting the normal prompt.
 */
export async function resolvePromptExperimentVariant(
  _configuredPrompt: TranslationConfiguredPrompt,
): Promise<PromptExperimentVariant | null> {
  return null
}

export async function exposePromptExperiment(
  _actionContext: TranslationActionContext,
  _expectedVariant: PromptExperimentVariant,
  _actionDedupeKey?: string,
): Promise<boolean> {
  return false
}

export function clearPromptExperimentAction(_actionId: string): void {}

export function clearPromptExperimentActionsByPrefix(_prefix: string): void {}

export function setupAnalyticsMessageHandlers(): void {
  onMessage("trackFeatureUsedEvent", () => undefined)
  onMessage("trackTranslationRequestedEvent", () => undefined)
  onMessage("resolvePromptExperimentVariant", () => null)
  onMessage("exposePromptExperiment", () => false)
  onMessage("clearPromptExperimentAction", () => undefined)
}
