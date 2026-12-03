import { z } from "zod"
import { langCodeISO6393Schema } from "@/types/languages"
import { FEATURE_KEYS, FEATURE_PROVIDER_DEFS } from "@/utils/constants/feature-providers"
import {
  MAX_SELECTION_OVERLAY_OPACITY,
  MIN_SELECTION_OVERLAY_OPACITY,
} from "@/utils/constants/selection"
import {
  doesProviderSupportsCapability,
  getProviderIdsForCapability,
} from "@/utils/providers/provider-registry"
import { languageDetectionConfigSchema } from "./language-detection"
import { isLLMProvider, providersConfigSchema } from "./provider"
import { siteRulesConfigSchema } from "./site-rules"
import { pageTranslationShortcutSchema, translateConfigSchema } from "./translate"

// Language schema
const languageSchema = z.object({
  sourceCode: langCodeISO6393Schema.or(z.literal("auto")),
  targetCode: langCodeISO6393Schema,
})

const selectionToolbarFeatureSchema = z.object({
  enabled: z.boolean(),
  providerId: z.string().nonempty(),
  shortcut: pageTranslationShortcutSchema,
})

// Text selection toolbar schema
const selectionToolbarSchema = z.object({
  enabled: z.boolean(),
  disabledSelectionToolbarPatterns: z.array(z.string()),
  opacity: z.number().min(MIN_SELECTION_OVERLAY_OPACITY).max(MAX_SELECTION_OVERLAY_OPACITY),
  features: z.object({
    translate: selectionToolbarFeatureSchema,
  }),
})

// context menu schema
const contextMenuSchema = z.object({
  enabled: z.boolean(),
})

// input translation language selector: 'sourceCode', 'targetCode', or fixed language code
const inputTranslationLangSchema = z.union([
  z.literal("sourceCode"),
  z.literal("targetCode"),
  langCodeISO6393Schema,
])

// input translation schema (triple-space trigger)
const inputTranslationSchema = z.object({
  enabled: z.boolean(),
  providerId: z.string().nonempty(),
  fromLang: inputTranslationLangSchema,
  toLang: inputTranslationLangSchema,
  enableCycle: z.boolean(),
  timeThreshold: z.number().min(100).max(1000),
})

export type InputTranslationLang = z.infer<typeof inputTranslationLangSchema>

// site control schema
const siteControlSchema = z.object({
  mode: z.enum(["blacklist", "whitelist"]),
  blacklistPatterns: z.array(z.string()),
  whitelistPatterns: z.array(z.string()),
})

const uiLanguageSchema = z
  .enum(["auto", "en", "es", "ja", "ko", "ru", "tr", "vi", "zh-CN", "zh-TW"])
  .default("auto")
export type UiLanguage = z.infer<typeof uiLanguageSchema>

// Complete config schema
export const configSchema = z
  .object({
    language: languageSchema,
    providersConfig: providersConfigSchema,
    translate: translateConfigSchema,
    languageDetection: languageDetectionConfigSchema,
    selectionToolbar: selectionToolbarSchema,
    contextMenu: contextMenuSchema,
    inputTranslation: inputTranslationSchema,
    siteControl: siteControlSchema,
    siteRules: siteRulesConfigSchema,
    uiLanguage: uiLanguageSchema,
  })
  .superRefine((data, ctx) => {
    for (const featureKey of FEATURE_KEYS) {
      const def = FEATURE_PROVIDER_DEFS[featureKey]
      const providerId = def.getProviderId(data)

      if (
        !doesProviderSupportsCapability(featureKey, data.providersConfig, providerId, {
          requireEnable: true,
        })
      ) {
        ctx.addIssue({
          code: "invalid_value",
          values: getProviderIdsForCapability(featureKey, data.providersConfig, {
            requireEnable: true,
          }),
          message: `Invalid provider id "${providerId}".`,
          path: [...def.configPath],
        })
        continue
      }
    }

    if (data.languageDetection.mode === "llm") {
      const ldProviderId = data.languageDetection.providerId
      if (!ldProviderId) {
        ctx.addIssue({
          code: "custom",
          message: `Language detection mode is "llm" but no providerId is configured.`,
          path: ["languageDetection", "providerId"],
        })
      } else {
        const ldProvider = data.providersConfig.find((p) => p.id === ldProviderId)
        if (!ldProvider) {
          ctx.addIssue({
            code: "custom",
            message: `Language detection provider "${ldProviderId}" not found in providersConfig.`,
            path: ["languageDetection", "providerId"],
          })
        } else {
          if (!isLLMProvider(ldProvider.provider)) {
            ctx.addIssue({
              code: "custom",
              message: `Language detection provider "${ldProviderId}" is not an LLM provider.`,
              path: ["languageDetection", "providerId"],
            })
          }
          if (!ldProvider.enabled) {
            ctx.addIssue({
              code: "custom",
              message: `Language detection provider "${ldProviderId}" must be enabled.`,
              path: ["languageDetection", "providerId"],
            })
          }
        }
      }
    }
  })

export type Config = z.infer<typeof configSchema>
