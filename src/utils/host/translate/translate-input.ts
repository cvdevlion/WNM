import type { Config, InputTranslationLang } from "@/types/config/config"
import type { LangCodeISO6393 } from "@/types/languages"
import { isLLMProviderConfig } from "@/types/config/provider"
import { getDetectedCodeFromStorage, getFinalSourceCode } from "@/utils/config/languages"
import { resolveProviderConfig } from "@/utils/constants/feature-providers"
import { getLocalConfig } from "../../config/storage"
import { translateTextCore } from "./translate-text-core"
import { getOrCreateWebPageContext } from "./webpage-context"
import { getOrGenerateWebPageSummary } from "./webpage-summary"

async function resolveInputLang(
  lang: InputTranslationLang,
  globalLangConfig: Config["language"],
): Promise<LangCodeISO6393> {
  if (lang === "sourceCode") {
    const detectedCode = await getDetectedCodeFromStorage()
    return getFinalSourceCode(globalLangConfig.sourceCode, detectedCode)
  }
  if (lang === "targetCode") {
    return globalLangConfig.targetCode
  }
  return lang
}

export async function translateTextForInput(
  text: string,
  fromLang: InputTranslationLang,
  toLang: InputTranslationLang,
): Promise<string> {
  const config = await getLocalConfig()
  if (!config) {
    throw new Error("No global config when translate text")
  }
  const providerConfig = resolveProviderConfig(config, "inputTranslation")

  const resolvedFromLang = await resolveInputLang(fromLang, config.language)
  const resolvedToLang = await resolveInputLang(toLang, config.language)

  if (resolvedFromLang === resolvedToLang) {
    return ""
  }

  let webPageContext:
    | { webTitle: string; webDescription?: string; webContent: string; webSummary?: string }
    | undefined
  if (isLLMProviderConfig(providerConfig)) {
    const rawContext = await getOrCreateWebPageContext()
    if (rawContext) {
      const webSummary = await getOrGenerateWebPageSummary(
        rawContext,
        providerConfig,
        config.translate.enableAIContentAware,
      )
      webPageContext = {
        webTitle: rawContext.webTitle,
        webDescription: rawContext.webDescription,
        webContent: rawContext.webContent,
        webSummary: webSummary ?? undefined,
      }
    }
  }

  return translateTextCore({
    text,
    langConfig: {
      sourceCode: resolvedFromLang,
      targetCode: resolvedToLang,
    },
    extraHashTags: [`inputTranslation:${fromLang}->${toLang}`],
    providerConfig,
    enableAIContentAware: config.translate.enableAIContentAware,
    webPageContext,
    preserveLineBreaks: true,
  })
}
