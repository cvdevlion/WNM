import { defineContentScript } from "#imports"
import { INPUT_REPLACE_REQUEST_TYPE } from "@/utils/constants/input-injector"
import { replaceText } from "./replace-text"

declare global {
  interface Window {
    __READ_FROG_INPUT_INJECTOR__?: boolean
  }
}

export default defineContentScript({
  matches: ["*://*/*"],
  world: "MAIN",
  runAt: "document_start",
  main() {
    if (window.__READ_FROG_INPUT_INJECTOR__) return

    window.__READ_FROG_INPUT_INJECTOR__ = true

    window.addEventListener("message", (event) => {
      if (event.source !== window) return
      if (event.origin !== window.location.origin) return
      const payload = event.data as { type?: unknown; text?: unknown } | null
      if (!payload || payload.type !== INPUT_REPLACE_REQUEST_TYPE) return
      if (typeof payload.text !== "string") return

      replaceText(payload.text)
    })
  },
})
