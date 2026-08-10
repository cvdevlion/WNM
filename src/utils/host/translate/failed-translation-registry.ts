import type { TranslationErrorInfo } from "@/types/translation-state"

export interface FailedTranslationUnit {
  id: string
  nodes: ChildNode[]
  error: TranslationErrorInfo
  createdAt: number
}

const failedUnits = new Map<string, FailedTranslationUnit>()
let nextFailureId = 0

export function registerFailedTranslationUnit(
  nodes: ChildNode[],
  error: TranslationErrorInfo,
): FailedTranslationUnit {
  const entry: FailedTranslationUnit = {
    id: `translation-failure-${++nextFailureId}`,
    nodes: [...nodes],
    error,
    createdAt: Date.now(),
  }
  failedUnits.set(entry.id, entry)
  return entry
}

export function takeFailedTranslationUnit(id: string): FailedTranslationUnit | null {
  const entry = failedUnits.get(id) ?? null
  if (entry) failedUnits.delete(id)
  return entry
}

export function getFailedTranslationUnitIds(): string[] {
  return [...failedUnits.keys()]
}

export function clearFailedTranslationUnits(): void {
  failedUnits.clear()
}

export function getFailedTranslationUnitCount(): number {
  return failedUnits.size
}
