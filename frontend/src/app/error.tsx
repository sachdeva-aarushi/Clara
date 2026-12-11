"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangleIcon, RefreshCwIcon } from "@/components/shared/icons";

interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function RouteError({ error, reset }: RouteErrorProps) {
  useEffect(() => {
    console.error("Clara route error:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-2xl py-8">
      <section className="rounded-md border border-[#BE123C]/30 bg-[#FFFFFF] p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#BE123C]/25 bg-[#BE123C]/8 text-[#BE123C]">
            <AlertTriangleIcon className="h-5 w-5" />
          </div>
          <div className="space-y-2">
            <h1 className="font-serif text-xl font-normal text-[#0F172A]">
              Workspace view failed to render
            </h1>
            <p className="text-sm leading-6 text-[#526987]">
              An unexpected client error interrupted this view. No hiring or
              review records were modified.
            </p>
            {error.message ? (
              <p className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#0F172A]">
                {error.message}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#183B63] bg-[#183B63] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#152F4D]"
              >
                <RefreshCwIcon className="h-3.5 w-3.5" />
                <span>Try again</span>
              </button>
              <Link
                href="/"
                className="inline-flex items-center rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
              >
                Return to Overview
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
