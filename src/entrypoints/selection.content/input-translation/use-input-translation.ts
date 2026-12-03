import { useAtomValue } from "jotai"
import { useCallback, useEffect, useRef } from "react"
import { toastManager } from "@/components/ui/base-ui/toast"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import { INPUT_REPLACE_REQUEST_TYPE } from "@/utils/constants/input-injector"
import { translateTextForInput } from "@/utils/host/translate/translate-input"
import { i18n } from "@/utils/i18n"

const SPACE_KEY = " "
const TRIGGER_COUNT = 3
const LAST_CYCLE_SWAPPED_KEY = "read-frog-input-translation-last-cycle-swapped"
const SPINNER_ID = "read-frog-input-translation-spinner"
const SENSITIVE_AUTOCOMPLETE_TOKENS = new Set([
  "current-password",
  "new-password",
  "one-time-code",
  "cc-number",
  "cc-csc",
  "cc-exp",
  "cc-exp-month",
  "cc-exp-year",
])
const CODE_EDITOR_SELECTOR = [
  ".monaco-editor",
  ".CodeMirror",
  ".cm-editor",
  ".ace_editor",
  '[role="code"]',
  "pre",
  "code",
].join(",")

/** Prevent user-triggered translation from sending credentials or source code
 * to a remote provider. Ordinary text inputs, textareas and rich-text editors
 * remain supported. */
export function isInputTranslationBlocked(element: HTMLElement): boolean {
  if (element instanceof HTMLInputElement && element.type === "password") return true

  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const autocomplete = element.autocomplete
      .split(/\s+/)
      .map((token) => token.toLowerCase())
      .filter(Boolean)
    if (autocomplete.some((token) => SENSITIVE_AUTOCOMPLETE_TOKENS.has(token))) return true
  }

  return element.matches(CODE_EDITOR_SELECTOR) || element.closest(CODE_EDITOR_SELECTOR) !== null
}

function getLastCycleSwapped(): boolean {
  try {
    return sessionStorage.getItem(LAST_CYCLE_SWAPPED_KEY) === "true"
  } catch {
    return false
  }
}

function setLastCycleSwapped(swapped: boolean): void {
  try {
    sessionStorage.setItem(LAST_CYCLE_SWAPPED_KEY, String(swapped))
  } catch {
    // sessionStorage may not be available
  }
}

function showSpinner(element: HTMLElement): () => void {
  const existingSpinner = document.getElementById(SPINNER_ID)
  if (existingSpinner) {
    existingSpinner.remove()
  }

  const spinner = document.createElement("span")
  spinner.id = SPINNER_ID

  spinner.style.cssText = `
    --rf-brand: oklch(76.034% 0.12361 82.191);
    position: absolute !important;
    display: inline-block !important;
    width: 10px !important;
    height: 10px !important;
    border: 3px solid #e5e5e5 !important;
    border-top: 3px solid var(--rf-brand) !important;
    border-radius: 50% !important;
    box-sizing: content-box !important;
    z-index: 999999 !important;
    pointer-events: none !important;
  `

  const prefersReducedMotion =
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false

  let animation: Animation | undefined
  if (!prefersReducedMotion) {
    animation = spinner.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], {
      duration: 600,
      iterations: Infinity,
      easing: "linear",
    })
  } else {
    spinner.style.borderTopColor = "var(--rf-brand)"
  }

  const rect = element.getBoundingClientRect()
  const scrollX = window.scrollX
  const scrollY = window.scrollY
  const spinnerSize = 16

  const top = rect.top + scrollY + (rect.height - spinnerSize) / 2
  const left = rect.right + scrollX - spinnerSize - 8

  spinner.style.top = `${top}px`
  spinner.style.left = `${left}px`

  document.body.appendChild(spinner)

  return () => {
    animation?.cancel()
    spinner.remove()
  }
}

function setTextWithUndo(
  element: HTMLInputElement | HTMLTextAreaElement | HTMLElement,
  text: string,
) {
  element.focus()

  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    element.select()
    document.execCommand("insertText", false, text)
    element.dispatchEvent(new Event("input", { bubbles: true }))
    return
  }

  if (element.isContentEditable) {
    window.postMessage({ type: INPUT_REPLACE_REQUEST_TYPE, text }, window.location.origin)
  }
}

export function useInputTranslation() {
  const inputTranslationConfig = useAtomValue(configFieldsAtomMap.inputTranslation)
  const spaceTimestampsRef = useRef<number[]>([])
  const isTranslatingRef = useRef(false)

  const handleTranslation = useCallback(
    async (element: HTMLInputElement | HTMLTextAreaElement | HTMLElement) => {
      if (isTranslatingRef.current) return

      if (isInputTranslationBlocked(element)) return

      let text: string
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        text = element.value
      } else if (element.isContentEditable) {
        text = element.textContent || ""
      } else {
        return
      }

      text = text.trim()

      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        setTextWithUndo(element, text)
      }

      if (!text) {
        return
      }

      let fromLang = inputTranslationConfig.fromLang
      let toLang = inputTranslationConfig.toLang

      if (inputTranslationConfig.enableCycle) {
        const wasSwapped = getLastCycleSwapped()
        if (wasSwapped) {
          setLastCycleSwapped(false)
        } else {
          ;[fromLang, toLang] = [toLang, fromLang]
          setLastCycleSwapped(true)
        }
      }

      isTranslatingRef.current = true
      const hideSpinner = showSpinner(element)
      const originalText = text

      try {
        const translatedText = await translateTextForInput(text, fromLang, toLang)

        let currentText: string
        if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
          currentText = element.value
        } else if (element.isContentEditable) {
          currentText = element.textContent || ""
        } else {
          currentText = originalText
        }

        if (currentText.trim() === originalText) {
          if (translatedText) {
            setTextWithUndo(element, translatedText)
          } else {
            toastManager.add({
              type: "warning",
              title: i18n.t("options.inputTranslation.feedback.noResult"),
            })
          }
        }
      } catch (error) {
        console.error("Input translation error:", error)
        toastManager.add({
          type: "error",
          title: i18n.t("options.inputTranslation.feedback.failed"),
        })
      } finally {
        hideSpinner()
        isTranslatingRef.current = false
      }
    },
    [
      inputTranslationConfig.fromLang,
      inputTranslationConfig.toLang,
      inputTranslationConfig.enableCycle,
    ],
  )

  useEffect(() => {
    if (!inputTranslationConfig.enabled) return undefined

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== SPACE_KEY) {
        spaceTimestampsRef.current = []
        return
      }

      const activeElement = document.activeElement
      const isInputField =
        activeElement instanceof HTMLInputElement ||
        activeElement instanceof HTMLTextAreaElement ||
        (activeElement instanceof HTMLElement && activeElement.isContentEditable)

      if (!isInputField || !activeElement) {
        spaceTimestampsRef.current = []
        return
      }
      if (isInputTranslationBlocked(activeElement)) {
        spaceTimestampsRef.current = []
        return
      }

      const now = Date.now()
      const timestamps = spaceTimestampsRef.current

      const timeThreshold = inputTranslationConfig.timeThreshold
      while (timestamps.length > 0 && now - timestamps[0]! > timeThreshold * (TRIGGER_COUNT - 1)) {
        timestamps.shift()
      }

      timestamps.push(now)

      if (timestamps.length >= TRIGGER_COUNT) {
        const allWithinThreshold = timestamps.every((ts, i) => {
          if (i === 0) return true
          return ts - timestamps[i - 1]! <= timeThreshold
        })

        if (allWithinThreshold) {
          event.preventDefault()
          spaceTimestampsRef.current = []
          void handleTranslation(activeElement)
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown, true)
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true)
    }
  }, [inputTranslationConfig.enabled, inputTranslationConfig.timeThreshold, handleTranslation])
}
