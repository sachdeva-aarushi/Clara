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
      className="rounded-2xl border border-[#EF6131]/40 bg-[#FFFFFF] p-5 shadow-[0_8px_24px_-8px_rgba(20,20,20,0.08)]"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#EF6131]/30 bg-[#EF6131]/10 text-[#EF6131]">
            <AlertTriangleIcon className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-[#141414]">{title}</h3>
              {code ? (
                <code className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] px-1.5 py-0.5 font-mono text-[11px] text-[#7A7A7A]">
                  {code}
                </code>
              ) : null}
            </div>
            <p className="text-sm text-[#141414]">{message}</p>
            {detail ? (
              <p className="text-xs text-[#7A7A7A]">{detail}</p>
            ) : null}
          </div>
        </div>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#141414] px-4 py-2 text-xs font-medium text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#EF6131]"
          >
            <RefreshCwIcon className="h-3.5 w-3.5" />
            <span>{retryLabel}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
