import { AlertTriangleIcon, RefreshCwIcon } from "@/components/shared/icons";

interface ErrorBannerProps {
  title?: string;
  message: string;
  code?: string;
  detail?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorBanner({
  title = "Unable to complete request",
  message,
  code,
  detail,
  onRetry,
  retryLabel = "Retry",
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="rounded-md border border-[#BE123C]/30 bg-[#FFFFFF] p-4 shadow-xs"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[#BE123C]/25 bg-[#BE123C]/8 text-[#BE123C]">
            <AlertTriangleIcon className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">{title}</h3>
              {code ? (
                <code className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[11px] text-[#526987]">
                  {code}
                </code>
              ) : null}
            </div>
            <p className="text-sm text-[#0F172A]">{message}</p>
            {detail ? (
              <p className="text-xs text-[#526987]">{detail}</p>
            ) : null}
          </div>
        </div>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#183B63] bg-[#183B63] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#152F4D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#183B63]"
          >
            <RefreshCwIcon className="h-3.5 w-3.5" />
            <span>{retryLabel}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
