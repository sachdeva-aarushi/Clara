"use client";

import Link from "next/link";
import { AlertTriangleIcon, RefreshCwIcon } from "@/components/shared/icons";

interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function RouteError({ error, reset }: RouteErrorProps) {
  return (
    <div className="rounded-[18px] border border-[#141414]/40 bg-[#FFFFFF] p-6 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)]">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#141414]/30 bg-[#141414]/10 text-[#141414]">
          <AlertTriangleIcon className="h-5 w-5" />
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-[#141414]">
            Something went wrong in this workspace view
          </h2>
          <p className="text-sm text-[#7A7A7A]">
            {error.message || "An unexpected client rendering error occurred."}
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#141414] px-4 py-2 text-xs font-medium text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#141414]"
            >
              <RefreshCwIcon className="h-3.5 w-3.5" />
              <span>Try again</span>
            </button>
            <Link
              href="/overview"
              className="inline-flex items-center rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#141414] hover:border-[#141414]"
            >
              Return to Overview
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
