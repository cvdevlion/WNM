import debounce from "debounce"

interface RetranslationBudget {
  windowStart: number
  passes: number
}

interface DebouncedRetry {
  (): void
  clear: () => void
}

/**
 * Rolling per-source retranslation budget and debounced retry scheduler.
 * Prevents rapidly mutating host widgets (tickers, countdowns, virtual lists)
 * from spinning up unbounded retranslation loops (#1831).
 */
export class RetranslationBudgetTracker {
  private static readonly WINDOW_MS = 10_000
  private static readonly MAX_PASSES_PER_WINDOW = 6
  private static readonly RETRY_DEBOUNCE_MS = 1_000

  private budgets = new WeakMap<HTMLElement, RetranslationBudget>()
  private retries = new WeakMap<HTMLElement, DebouncedRetry>()
  // Strong and enumerable so reset() can cancel armed timers; entries are
  // removed when a retry fires so the set only holds pending timers.
  private pendingRetries = new Set<DebouncedRetry>()

  consume(source: HTMLElement): boolean {
    const now = Date.now()
    const budget = this.budgets.get(source)
    if (!budget || now - budget.windowStart > RetranslationBudgetTracker.WINDOW_MS) {
      this.budgets.set(source, { windowStart: now, passes: 1 })
      return true
    }
    if (budget.passes >= RetranslationBudgetTracker.MAX_PASSES_PER_WINDOW) {
      return false
    }
    budget.passes += 1
    return true
  }

  scheduleRetry(source: HTMLElement, callback: () => void): void {
    let retry = this.retries.get(source)
    if (!retry) {
      const debounced = debounce(() => {
        this.pendingRetries.delete(debounced)
        callback()
      }, RetranslationBudgetTracker.RETRY_DEBOUNCE_MS) as unknown as DebouncedRetry
      retry = debounced
      this.retries.set(source, retry)
    }
    this.pendingRetries.add(retry)
    retry()
  }

  reset(): void {
    this.pendingRetries.forEach((retry) => retry.clear())
    this.pendingRetries.clear()
    this.retries = new WeakMap()
    this.budgets = new WeakMap()
  }
}
