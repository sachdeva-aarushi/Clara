interface LoadingStateProps {
  label?: string;
  description?: string;
  rows?: number;
}

export function LoadingState({
  label = "Loading workspace data",
  description,
  rows = 3,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)]"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-[#E7E7E7] border-t-[#EF6131]"
        />
        <span className="text-sm font-medium text-[#141414]">{label}</span>
      </div>
      {description ? (
        <p className="mt-1.5 text-xs text-[#7A7A7A]">{description}</p>
      ) : null}
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="h-3.5 animate-pulse rounded-full bg-[#F6F6F6]"
            style={{ width: `${92 - index * 12}%` }}
          />
        ))}
      </div>
    </div>
  );
}
