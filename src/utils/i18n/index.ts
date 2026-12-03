import type { GeneratedI18nStructure } from "#i18n"
import type { UiLanguage } from "@/types/config/config"
import i18next, { changeLanguage, init, t as translate } from "i18next"
import { resolveUiLocale } from "./locale-map"
import { DEFAULT_UI_LOCALE, loadLocaleResource, type SupportedUiLocale } from "./resources"

type Substitution = string | number

type SubstitutionTuple<N extends number, Acc extends Substitution[] = []> = Acc["length"] extends N
  ? Acc
  : SubstitutionTuple<N, [...Acc, Substitution]>

export type I18nKey = keyof GeneratedI18nStructure

type FacadeT = <K extends I18nKey>(
  key: K,
  ...args: GeneratedI18nStructure[K]["substitutions"] extends 0
    ? []
    : [substitutions: SubstitutionTuple<GeneratedI18nStructure[K]["substitutions"]>]
) => string

let initialized = false
let initPromise: Promise<void> | null = null

const I18NEXT_OPTIONS = {
  resources: {},
  fallbackLng: DEFAULT_UI_LOCALE,
  supportedLngs: false as const,
  keySeparator: ".",
  nsSeparator: false as const,
  parseMissingKeyHandler: () => "",
  interpolation: {
    escapeValue: false,
    skipOnVariables: true,
  },
  initImmediate: false as const,
} as const

async function ensureLocaleBundle(lng: SupportedUiLocale): Promise<void> {
  if (i18next.hasResourceBundle(lng, "translation")) return
  const tree = await loadLocaleResource(lng)
  if (Object.keys(tree).length > 0) {
    i18next.addResourceBundle(lng, "translation", tree, true, true)
  }
}

export async function initI18n(uiLanguage: UiLanguage = "auto"): Promise<void> {
  const lng = resolveUiLocale(uiLanguage)
  if (initialized) {
    await ensureLocaleBundle(lng)
    if (i18next.language !== lng) {
      await changeLanguage(lng)
    }
    return
  }

  if (!initPromise) {
    initPromise = (async () => {
      const localesToLoad: SupportedUiLocale[] =
        lng === DEFAULT_UI_LOCALE ? [DEFAULT_UI_LOCALE] : [DEFAULT_UI_LOCALE, lng]
      const entries = await Promise.all(
        localesToLoad.map(async (locale) => [locale, { translation: await loadLocaleResource(locale) }] as const),
      )
      await init({
        ...I18NEXT_OPTIONS,
        resources: Object.fromEntries(entries),
        lng,
      })
      initialized = true
    })().finally(() => {
      initPromise = null
    })
  }

  await initPromise
  if (i18next.language !== lng) {
    await ensureLocaleBundle(lng)
    await changeLanguage(lng)
  }
}

export async function setUiLanguage(uiLanguage: UiLanguage): Promise<void> {
  const lng = resolveUiLocale(uiLanguage)
  if (!initialized) {
    await initI18n(uiLanguage)
    return
  }
  await ensureLocaleBundle(lng)
  if (i18next.language !== lng) {
    await changeLanguage(lng)
  }
}

function rawT(key: string, substitutions?: Substitution[]): string {
  const options = substitutions
    ? Object.fromEntries(substitutions.map((value, index) => [String(index), value]))
    : undefined
  return translate(key, options)
}

export const i18n: { t: FacadeT } = { t: rawT }
