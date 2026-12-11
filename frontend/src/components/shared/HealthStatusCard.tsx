"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ErrorBanner } from "@/components/shared/ErrorBanner";
import { LoadingState } from "@/components/shared/LoadingState";
import { StatusBadge, type StatusVariant } from "@/components/shared/StatusBadge";
import {
  CheckCircleIcon,
  CpuIcon,
  DatabaseIcon,
  RefreshCwIcon,
} from "@/components/shared/icons";
import { ApiClientError, getHealth } from "@/lib/api/client";
import { frontendEnv } from "@/lib/env";
import type { DatabaseConnectionStatus, HealthResponse } from "@/types/api";

interface HealthErrorState {
  message: string;
  code: string;
  detail: string | null;
}

function getDatabaseBadge(status: DatabaseConnectionStatus): {
  variant: StatusVariant;
  label: string;
} {
  switch (status) {
    case "connected":
      return { variant: "ok", label: "Connected" };
    case "unconfigured":
      return { variant: "warning", label: "Unconfigured" };
    case "disconnected":
      return { variant: "critical", label: "Disconnected" };
  }
}

function extractErrorState(error: unknown): HealthErrorState {
  if (error instanceof ApiClientError) {
    let detail: string | null = null;
    if (
      error.details &&
      !Array.isArray(error.details) &&
      typeof error.details.reason === "string"
    ) {
      detail = error.details.reason;
    } else if (error.isNetworkError) {
      detail = `Ensure FastAPI is running at ${frontendEnv.apiBaseUrl}.`;
    }
    return {
      message: error.message,
      code: error.code,
      detail,
    };
  }
  return {
    message: "Unexpected error while checking backend health.",
    code: "UNKNOWN_ERROR",
    detail: null,
  };
}

export function HealthStatusCard() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<HealthErrorState | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const handleRefresh = useCallback(() => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsRefreshing(true);

    getHealth(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setHealth(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setHealth(null);
          setError(extractErrorState(err));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    getHealth(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setHealth(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setHealth(null);
          setError(extractErrorState(err));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, []);

  if (isLoading) {
    return (
      <LoadingState
        label="Checking backend health"
        description={`Requesting GET ${frontendEnv.apiBaseUrl}/api/health`}
      />
    );
  }

  if (error) {
    return (
      <ErrorBanner
        title="Backend health check unavailable"
        message={error.message}
        code={error.code}
        detail={error.detail}
        onRetry={handleRefresh}
        retryLabel={isRefreshing ? "Retrying..." : "Retry health check"}
      />
    );
  }

  if (!health) {
    return null;
  }

  const dbBadge = getDatabaseBadge(health.database.status);
  const overallVariant: StatusVariant =
    health.status === "ok" ? "ok" : "warning";
  const overallLabel =
    health.status === "ok" ? "Service Operational" : "Service Degraded";

  return (
    <section
      aria-labelledby="backend-health-heading"
      className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs"
    >
      <div className="flex flex-col gap-3 border-b border-[#CBD5E1] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id="backend-health-heading"
              className="font-serif text-lg font-normal text-[#0F172A]"
            >
              Backend Service Readiness
            </h2>
            <StatusBadge
              variant={overallVariant}
              showDot
              label={overallLabel}
            />
          </div>
          <p className="text-xs text-[#526987]">
            Live status from{" "}
            <code className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[11px] text-[#0F172A]">
              GET /api/health
            </code>{" "}
            at {frontendEnv.apiBaseUrl}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCwIcon
            className={`h-3.5 w-3.5 text-[#526987] ${
              isRefreshing ? "animate-spin" : ""
            }`}
          />
          <span>{isRefreshing ? "Refreshing..." : "Refresh status"}</span>
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#526987] uppercase">
              <CheckCircleIcon className="h-3.5 w-3.5 text-[#183B63]" />
              <span>API Runtime</span>
            </span>
            <StatusBadge variant="navy" label={`v${health.version}`} />
          </div>
          <dl className="mt-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#526987]">Service</dt>
              <dd className="font-mono font-medium text-[#0F172A]">
                {health.service}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#526987]">Environment</dt>
              <dd className="font-medium text-[#0F172A]">
                {health.environment}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#526987]">Demo mode</dt>
              <dd className="font-medium text-[#0F172A]">
                {health.demo_mode ? "Enabled (Synthetic)" : "Disabled"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#526987] uppercase">
              <DatabaseIcon className="h-3.5 w-3.5 text-[#183B63]" />
              <span>Database</span>
            </span>
            <StatusBadge
              variant={dbBadge.variant}
              showDot
              label={dbBadge.label}
            />
          </div>
          <p className="mt-3 text-xs leading-5 text-[#526987]">
            {health.database.detail
              ? health.database.detail
              : "PostgreSQL connection verified via backend health probe."}
          </p>
        </div>

        <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#526987] uppercase">
              <CpuIcon className="h-3.5 w-3.5 text-[#183B63]" />
              <span>AI Provider</span>
            </span>
            <StatusBadge
              variant={health.ai.configured ? "teal" : "warning"}
              showDot
              label={health.ai.configured ? "Configured" : "Not Configured"}
            />
          </div>
          <dl className="mt-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#526987]">Provider</dt>
              <dd className="font-mono font-medium uppercase text-[#0F172A]">
                {health.ai.provider}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#526987]">Model</dt>
              <dd className="truncate font-mono font-medium text-[#0F172A]">
                {health.ai.model}
              </dd>
            </div>
          </dl>
          {!health.ai.configured ? (
            <p className="mt-2 text-[11px] leading-4 text-[#B45309]">
              Set GROQ_API_KEY in backend environment before running AI
              endpoints.
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#CBD5E1] pt-3 text-xs text-[#526987]">
        <span>Last server timestamp: {health.timestamp}</span>
        <span>
          Health checks verify connectivity without invoking external AI calls.
        </span>
      </div>
    </section>
  );
}
