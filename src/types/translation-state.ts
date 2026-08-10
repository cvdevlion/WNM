import { z } from "zod"

export const translationErrorSchema = z.object({
  kind: z.enum([
    "configuration",
    "authentication",
    "quota",
    "rateLimit",
    "network",
    "provider",
    "unknown",
  ]),
  message: z.string().optional(),
  statusCode: z.number().int().optional(),
})

export const translationStateSchema = z.object({
  enabled: z.boolean(),
  status: z.enum(["idle", "scanning", "translating", "completed", "partial", "error"]).optional(),
  progress: z
    .object({
      total: z.number().int().nonnegative(),
      completed: z.number().int().nonnegative(),
      failed: z.number().int().nonnegative(),
      active: z.number().int().nonnegative(),
    })
    .optional(),
  error: translationErrorSchema.optional(),
  updatedAt: z.number().optional(),
  origin: z.string().optional(),
  // Set when the user manually turned translation off (popup, floating
  // button, shortcut, touch gesture, context menu). Scoped by `origin`;
  // auto-translation must not force the page back on while this is set.
  userDisabled: z.boolean().optional(),
})

export type TranslationState = z.infer<typeof translationStateSchema>
export type TranslationErrorInfo = z.infer<typeof translationErrorSchema>
