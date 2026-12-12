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
      className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200"
    >
      <div className="flex flex-col gap-3 border-b border-[#E7E7E7] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id="backend-health-heading"
              className="font-sans text-lg font-normal text-[#141414]"
            >
              Backend Service Readiness
            </h2>
            <StatusBadge
              variant={overallVariant}
              showDot
              label={overallLabel}
            />
          </div>
          <p className="text-xs text-[#7A7A7A]">
            Live status from{" "}
            <code className="rounded border border-[#E7E7E7] bg-[#F6F6F6] px-1.5 py-0.5 font-mono text-[11px] text-[#141414]">
              GET /api/health
            </code>{" "}
            at {frontendEnv.apiBaseUrl}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141414] transition-colors hover:bg-[#F6F6F6] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCwIcon
            className={`h-3.5 w-3.5 text-[#7A7A7A] ${
              isRefreshing ? "animate-spin" : ""
            }`}
          />
          <span>{isRefreshing ? "Refreshing..." : "Refresh status"}</span>
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#7A7A7A] uppercase">
              <CheckCircleIcon className="h-3.5 w-3.5 text-[#141414]" />
              <span>API Runtime</span>
            </span>
            <StatusBadge variant="navy" label={`v${health.version}`} />
          </div>
          <dl className="mt-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#7A7A7A]">Service</dt>
              <dd className="font-mono font-medium text-[#141414]">
                {health.service}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#7A7A7A]">Environment</dt>
              <dd className="font-medium text-[#141414]">
                {health.environment}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#7A7A7A]">Demo mode</dt>
              <dd className="font-medium text-[#141414]">
                {health.demo_mode ? "Enabled (Synthetic)" : "Disabled"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#7A7A7A] uppercase">
              <DatabaseIcon className="h-3.5 w-3.5 text-[#141414]" />
              <span>Database</span>
            </span>
            <StatusBadge
              variant={dbBadge.variant}
              showDot
              label={dbBadge.label}
            />
          </div>
          <p className="mt-3 text-xs leading-5 text-[#7A7A7A]">
            {health.database.detail
              ? health.database.detail
              : "PostgreSQL connection verified via backend health probe."}
          </p>
        </div>

        <div className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#7A7A7A] uppercase">
              <CpuIcon className="h-3.5 w-3.5 text-[#141414]" />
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
              <dt className="text-[#7A7A7A]">Provider</dt>
              <dd className="font-mono font-medium uppercase text-[#141414]">
                {health.ai.provider}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#7A7A7A]">Model</dt>
              <dd className="truncate font-mono font-medium text-[#141414]">
                {health.ai.model}
              </dd>
            </div>
          </dl>
          {!health.ai.configured ? (
            <p className="mt-2 text-[11px] leading-4 text-[#EF6131]">
              Set GROQ_API_KEY in backend environment before running AI
              endpoints.
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E7E7] pt-3 text-xs text-[#7A7A7A]">
        <span>Last server timestamp: {health.timestamp}</span>
        <span>
          Health checks verify connectivity without invoking external AI calls.
        </span>
      </div>
    </section>
  );
}
