/**
 * Sets up URL change detection via multiple strategies.
 * Returns a cleanup function to remove all listeners and stop polling.
 */
export function setupUrlChangeListener(signal?: AbortSignal): () => void {
  const EVENT_NAME = "extension:URLChange"

  const isSamePage = (from: string, to: string) => {
    try {
      const fromUrl = new URL(from)
      const toUrl = new URL(to)

      return fromUrl.origin === toUrl.origin && fromUrl.pathname === toUrl.pathname
    } catch {
      return false
    }
  }

  const fire = (from: string, to: string, reason: string) => {
    if (from === to) return

    if (isSamePage(from, to)) return

    const ev = new CustomEvent(EVENT_NAME, { detail: { from, to, reason } })
    window.dispatchEvent(ev)
  }

  /* ---------- 1. pushState / replaceState ---------- */
  let prev = location.href
  const originals: Partial<Record<"pushState" | "replaceState", History["pushState"]>> = {}
  ;(["pushState", "replaceState"] as const).forEach((fn) => {
    const orig = history[fn]
    originals[fn] = orig
    history[fn] = function (...args: Parameters<History["pushState"]>) {
      orig.apply(this, args)
      const now = location.href
      fire(prev, now, fn)
      prev = now
    }
  })

  /* ---------- 2. popstate / hashchange ---------- */
  const onPopState = () => {
    const now = location.href
    fire(prev, now, "popstate")
    prev = now
  }
  const onHashChange = () => {
    const now = location.href
    fire(prev, now, "hashchange")
    prev = now
  }

  window.addEventListener("popstate", onPopState, { signal })
  window.addEventListener("hashchange", onHashChange, { signal })

  /* ---------- 3. Modern Navigation API (only Chrome/Edge) ---------- */
  let removeNavigateListener: (() => void) | null = null
  const nav = window.navigation as
    | (EventTarget & { currentEntry?: { url?: string } | null })
    | undefined
  if (nav) {
    const onCurrentEntryChange = () => {
      const now = nav.currentEntry?.url ?? location.href
      fire(prev, now, "currententrychange")
      prev = now
    }
    nav.addEventListener("currententrychange", onCurrentEntryChange, { signal })
    removeNavigateListener = () => {
      nav.removeEventListener("currententrychange", onCurrentEntryChange)
    }
  }

  /* ---------- 4. Fallback polling (Firefox/Safari only) ---------- */
  let intervalId: ReturnType<typeof setInterval> | null = null
  if (!["chrome", "edge"].includes(import.meta.env.BROWSER)) {
    intervalId = setInterval(() => {
      const now = location.href
      if (now !== prev) {
        fire(prev, now, "interval")
        prev = now
      }
    }, 1000)
  }

  /* ---------- Cleanup ---------- */
  return () => {
    for (const fn of ["pushState", "replaceState"] as const) {
      const original = originals[fn]
      if (original) {
        history[fn] = original
      }
    }

    window.removeEventListener("popstate", onPopState)
    window.removeEventListener("hashchange", onHashChange)
    removeNavigateListener?.()

    if (intervalId !== null) {
      clearInterval(intervalId)
      intervalId = null
    }
  }
}
