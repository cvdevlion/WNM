import type { APIProviderConfig } from "@/types/config/provider"
import type { ProviderReadinessIssue } from "@/utils/provider-readiness"
import type { ProviderConnectionFailureKind } from "@/utils/providers/connection-feedback"
import {
  IconAlertTriangle,
  IconCheck,
  IconClock,
  IconLink,
  IconPlugConnected,
  IconX,
} from "@tabler/icons-react"
import { useMutation } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import LoadingDots from "@/components/loading-dots"
import { Button } from "@/components/ui/base-ui/button"
import { getObjectWithoutAPIKeys } from "@/utils/config/api"
import { DEFAULT_CONFIG } from "@/utils/constants/config"
import { executeTranslate } from "@/utils/host/translate/execute-translate"
import { i18n } from "@/utils/i18n"
import { getTranslatePrompt } from "@/utils/prompts/translate"
import { getProviderReadinessIssue } from "@/utils/provider-readiness"
import { classifyProviderConnectionFailure } from "@/utils/providers/connection-feedback"
import { getProviderConnectionURL } from "@/utils/providers/connection-url"

const SLOW_CONNECTION_THRESHOLD_MS = 3_000

type ConnectionTestFeedback = "success" | "failed" | "slow"

interface ConnectionTestFeedbackState {
  status: ConnectionTestFeedback
  requestId: number
  provider: APIProviderConfig["provider"]
  apiKey: string | undefined
  connectionURL: string | undefined
  providerSpecificSettings: unknown
  durationMs: number
  failureKind?: ProviderConnectionFailureKind
  failureMessage?: string
}

interface ConnectionTestVariables {
  requestId: number
  startedAt: number
}

const readinessCopyKeys = {
  "missing-api-key": {
    title: "options.apiProviders.testConnection.readiness.missingApiKeyTitle",
    description: "options.apiProviders.testConnection.readiness.missingApiKeyDescription",
  },
  "missing-endpoint": {
    title: "options.apiProviders.testConnection.readiness.missingEndpointTitle",
    description: "options.apiProviders.testConnection.readiness.missingEndpointDescription",
  },
  "invalid-endpoint": {
    title: "options.apiProviders.testConnection.readiness.invalidEndpointTitle",
    description: "options.apiProviders.testConnection.readiness.invalidEndpointDescription",
  },
  "placeholder-endpoint": {
    title: "options.apiProviders.testConnection.readiness.placeholderEndpointTitle",
    description: "options.apiProviders.testConnection.readiness.placeholderEndpointDescription",
  },
  "missing-model": {
    title: "options.apiProviders.testConnection.readiness.missingModelTitle",
    description: "options.apiProviders.testConnection.readiness.missingModelDescription",
  },
} as const satisfies Record<
  Exclude<ProviderReadinessIssue, "disabled">,
  { title: string; description: string }
>

const failureCopyKeys = {
  authentication: {
    title: "options.apiProviders.testConnection.failures.authenticationTitle",
    description: "options.apiProviders.testConnection.failures.authenticationDescription",
  },
  endpoint: {
    title: "options.apiProviders.testConnection.failures.endpointTitle",
    description: "options.apiProviders.testConnection.failures.endpointDescription",
  },
  model: {
    title: "options.apiProviders.testConnection.failures.modelTitle",
    description: "options.apiProviders.testConnection.failures.modelDescription",
  },
  "rate-limit": {
    title: "options.apiProviders.testConnection.failures.rateLimitTitle",
    description: "options.apiProviders.testConnection.failures.rateLimitDescription",
  },
  timeout: {
    title: "options.apiProviders.testConnection.failures.timeoutTitle",
    description: "options.apiProviders.testConnection.failures.timeoutDescription",
  },
  unknown: {
    title: "options.apiProviders.testConnection.failures.unknownTitle",
    description: "options.apiProviders.testConnection.failures.unknownDescription",
  },
} as const satisfies Record<ProviderConnectionFailureKind, { title: string; description: string }>

function durationLabel(durationMs: number): string {
  return durationMs < 1_000 ? `${durationMs} ms` : `${(durationMs / 1_000).toFixed(1)} s`
}

export function ConnectionTestButton({ providerConfig }: { providerConfig: APIProviderConfig }) {
  const { apiKey, provider } = providerConfig
  const connectionURL = getProviderConnectionURL(providerConfig)
  const providerSpecificSettings =
    "providerSpecificSettings" in providerConfig
      ? providerConfig.providerSpecificSettings
      : undefined
  const [feedback, setFeedback] = useState<ConnectionTestFeedbackState | null>(null)
  const latestRequestIdRef = useRef(0)

  const mutation = useMutation({
    // API keys must never enter the mutation key or devtools cache.
    mutationKey: ["apiConnection", getObjectWithoutAPIKeys(providerConfig)],
    mutationFn: async (_variables: ConnectionTestVariables) => {
      return await executeTranslate(
        "Hi",
        DEFAULT_CONFIG.language,
        providerConfig,
        getTranslatePrompt,
      )
    },
  })

  const handleTestConnection = () => {
    setFeedback(null)
    const requestId = latestRequestIdRef.current + 1
    latestRequestIdRef.current = requestId
    const startedAt = Date.now()

    mutation.mutate(
      { requestId, startedAt },
      {
        onSuccess: (_data, variables) => {
          if (variables.requestId !== latestRequestIdRef.current) return
          const durationMs = Date.now() - variables.startedAt
          setFeedback({
            status: durationMs > SLOW_CONNECTION_THRESHOLD_MS ? "slow" : "success",
            requestId: variables.requestId,
            provider,
            apiKey,
            connectionURL,
            providerSpecificSettings,
            durationMs,
          })
        },
        onError: (error, variables) => {
          if (variables.requestId !== latestRequestIdRef.current) return
          setFeedback({
            status: "failed",
            requestId: variables.requestId,
            provider,
            apiKey,
            connectionURL,
            providerSpecificSettings,
            durationMs: Date.now() - variables.startedAt,
            failureKind: classifyProviderConnectionFailure(error),
            failureMessage: error instanceof Error ? error.message : String(error),
          })
        },
      },
    )
  }

  useEffect(() => {
    latestRequestIdRef.current += 1
    setFeedback(null)
    mutation.reset()
    // eslint-disable-next-line react/exhaustive-deps
  }, [provider, apiKey, connectionURL, providerSpecificSettings])

  useEffect(() => {
    return () => {
      latestRequestIdRef.current += 1
    }
  }, [])

  const visibleFeedback =
    feedback &&
    feedback.requestId === latestRequestIdRef.current &&
    feedback.provider === provider &&
    feedback.apiKey === apiKey &&
    feedback.connectionURL === connectionURL &&
    feedback.providerSpecificSettings === providerSpecificSettings
      ? feedback
      : null
  const readinessIssue = getProviderReadinessIssue(providerConfig)
  // A disabled provider may be tested before it is assigned to a feature.
  const connectionReadinessIssue = readinessIssue === "disabled" ? null : readinessIssue

  let panelState: "failed" | "idle" | "pending" | "success" | "warning" = "idle"
  let PanelIcon = IconPlugConnected
  let title = i18n.t("options.apiProviders.testConnection.readyTitle")
  let description = i18n.t("options.apiProviders.testConnection.readyDescription")

  if (connectionReadinessIssue) {
    panelState = "warning"
    PanelIcon = IconAlertTriangle
    const copy = readinessCopyKeys[connectionReadinessIssue]
    title = i18n.t(copy.title)
    description = i18n.t(copy.description)
  } else if (mutation.isPending) {
    panelState = "pending"
    PanelIcon = IconClock
    title = i18n.t("options.apiProviders.testConnection.testingTitle")
    description = i18n.t("options.apiProviders.testConnection.testingDescription")
  } else if (visibleFeedback?.status === "failed") {
    panelState = "failed"
    PanelIcon = IconX
    const copy = failureCopyKeys[visibleFeedback.failureKind ?? "unknown"]
    title = i18n.t(copy.title)
    description = i18n.t(copy.description)
  } else if (visibleFeedback) {
    panelState = visibleFeedback.status === "slow" ? "warning" : "success"
    PanelIcon = visibleFeedback.status === "slow" ? IconClock : IconCheck
    title = i18n.t(
      visibleFeedback.status === "slow"
        ? "options.apiProviders.testConnection.slowTitle"
        : "options.apiProviders.testConnection.successTitle",
    )
    description = i18n.t("options.apiProviders.testConnection.duration", [
      durationLabel(visibleFeedback.durationMs),
    ])
  }

  return (
    <div className="provider-connection-panel" data-state={panelState} aria-live="polite">
      <span className="provider-connection-panel__icon" aria-hidden="true">
        <PanelIcon />
      </span>
      <div className="provider-connection-panel__copy">
        <strong>{title}</strong>
        <p>{description}</p>
        {visibleFeedback?.status === "failed" && visibleFeedback.failureMessage && (
          <details>
            <summary>{i18n.t("options.apiProviders.testConnection.errorDetails")}</summary>
            <code>{visibleFeedback.failureMessage}</code>
          </details>
        )}
      </div>
      <Button
        size="sm"
        variant="outline"
        className="provider-connection-panel__button"
        onClick={handleTestConnection}
        disabled={mutation.isPending || connectionReadinessIssue !== null}
      >
        {mutation.isPending ? (
          <>
            <LoadingDots className="scale-75" />
            {i18n.t("options.apiProviders.testConnection.testing")}
          </>
        ) : (
          <>
            <IconLink className="size-4" aria-hidden="true" />
            {visibleFeedback
              ? i18n.t("options.apiProviders.testConnection.retest")
              : i18n.t("options.apiProviders.testConnection.button")}
          </>
        )}
      </Button>
    </div>
  )
}
