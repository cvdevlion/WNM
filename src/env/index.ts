import { createEnv } from "@t3-oss/env-core"
import { createExtensionClientEnvSchema, resolveExtensionEnv } from "./shared"

// Hosted-service settings inherited from upstream are optional. This extension does not
// require an official API, OAuth application, analytics project, or shared AI account.
const extensionClientEnvSchema = createExtensionClientEnvSchema(false)

export const env = createEnv({
  clientPrefix: "WXT_",
  client: extensionClientEnvSchema,
  runtimeEnv: resolveExtensionEnv(import.meta.env),
  emptyStringAsUndefined: true,
})
