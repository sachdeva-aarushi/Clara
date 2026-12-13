"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ArrowRightIcon } from "@/components/shared/icons";
import { listNotifications } from "@/lib/api/client";
import type { NotificationItem } from "@/types/api";

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [highCount, setHighCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    listNotifications(controller.signal)
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setHighCount(res.high_count);
      })
      .catch(() => {
        // Keep header non-blocking if backend is offline
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Open persisted integrity notifications"
        aria-expanded={open}
        className="relative inline-flex h-9 items-center gap-2 rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3 text-xs font-medium text-[#141414] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414]"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4 text-[#141414]"
          aria-hidden="true"
        >
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        <span className="hidden sm:inline">Alerts</span>
        {items.length > 0 ? (
          <span
            className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-semibold text-white ${
              highCount > 0 ? "bg-[#141414]" : "bg-[#141414]"
            }`}
          >
            {items.length}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Clara integrity alerts"
          className="absolute right-0 z-50 mt-2 w-80 rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-4 shadow-[0_18px_40px_-12px_rgba(20,20,20,0.22)] sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-[#E7E7E7] pb-2.5">
            <div>
              <p className="text-xs font-semibold text-[#141414]">
                Persisted Integrity Alerts
              </p>
              <p className="text-[11px] text-[#7A7A7A]">
                Click any item to open its supporting record
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-[#7A7A7A] hover:text-[#141414]"
            >
              Close
            </button>
          </div>

          {items.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#7A7A7A]">
              No open alerts or pending reviews.
            </p>
          ) : (
            <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
              {items.slice(0, 8).map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.target_href}
                    onClick={() => setOpen(false)}
                    className="block rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-3 transition-all duration-200 hover:border-[#141414] hover:bg-[#FFFFFF]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge
                        variant={
                          item.severity === "high"
                            ? "critical"
                            : item.severity === "medium"
                              ? "warning"
                              : "neutral"
                        }
                        label={item.severity.toUpperCase()}
                      />
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#141414]">
                        <span>Open</span>
                        <ArrowRightIcon className="h-3 w-3" />
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-[#141414]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-[#7A7A7A]">
                      {item.description}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
