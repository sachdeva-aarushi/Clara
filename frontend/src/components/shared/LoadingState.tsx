interface LoadingStateProps {
  label?: string;
  description?: string;
}

export function LoadingState({
  label = "Loading workspace data",
  description = "Checking service readiness and configuration.",
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-[#CBD5E1] border-t-[#183B63]"
        />
        <div>
          <p className="text-sm font-medium text-[#0F172A]">{label}</p>
          <p className="text-xs text-[#526987]">{description}</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="h-14 animate-pulse rounded border border-[#CBD5E1]/70 bg-[#F8FAFC]" />
        <div className="h-14 animate-pulse rounded border border-[#CBD5E1]/70 bg-[#F8FAFC]" />
        <div className="h-14 animate-pulse rounded border border-[#CBD5E1]/70 bg-[#F8FAFC]" />
      </div>
    </div>
  );
}
