"use client";

import { useEffect, useState } from "react";
import { useMotionValueEvent } from "framer-motion";
import { NAV_LINKS, WORKSPACE_URL } from "../../lib/marketing-config";
import { SmartLink, useScrollRoot } from "./shared";

export function Header() {
  const { scrollY } = useScrollRoot();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useMotionValueEvent(scrollY, "change", (v) => setScrolled(v > 48));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const light = scrolled || open;

  return (
    <header
      className={`sticky top-0 z-50 -mb-[72px] h-[72px] border-b transition-colors duration-500 ${
        light
          ? "border-[var(--border)] bg-[var(--ivory)] text-[var(--ink)]"
          : "border-transparent bg-transparent text-[var(--ivory)]"
      }`}
    >
      <a
        href="#main"
        className="absolute left-4 top-[-80px] bg-[var(--orange)] px-4 py-2 text-sm font-semibold text-[var(--ink)] focus:top-3"
      >
        Skip to content
      </a>
      <div className="mx-auto grid h-full max-w-[1600px] grid-cols-[1fr_auto] items-center px-6 md:px-10 lg:grid-cols-[1fr_auto_1fr]">
        <a
          href="#top"
          aria-label="Clara, back to top"
          className="inline-flex items-center gap-2.5"
        >
          <img
            src="/clara-logo.png"
            alt="Clara logo"
            className="h-7 w-7 object-contain"
          />
          <span className="display text-[1.35rem] tracking-[0.34em]">CLARA</span>
        </a>

        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center gap-9">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  className="text-[0.8125rem] font-medium underline decoration-transparent decoration-2 underline-offset-[10px] transition-colors duration-300 hover:decoration-[var(--orange)]"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center justify-end gap-4">
          <SmartLink
            href={WORKSPACE_URL}
            className={`hidden min-h-[44px] items-center px-6 text-[0.8125rem] font-semibold tracking-[0.04em] transition-colors duration-300 sm:inline-flex ${
              light
                ? "bg-[var(--ink)] text-[var(--ivory)] hover:bg-[var(--orange)] hover:text-[var(--ink)]"
                : "bg-[var(--ivory)] text-[var(--ink)] hover:bg-[var(--orange)]"
            }`}
          >
            Launch Workspace
          </SmartLink>
          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            <span className="relative block h-3 w-6" aria-hidden="true">
              <span
                className={`absolute left-0 h-px w-6 bg-current transition-all duration-300 ${
                  open ? "top-1.5 rotate-45" : "top-0"
                }`}
              />
              <span
                className={`absolute left-0 h-px w-6 bg-current transition-all duration-300 ${
                  open ? "top-1.5 -rotate-45" : "top-3"
                }`}
              />
            </span>
          </button>
        </div>
      </div>

      {open && (
        <div
          id="mobile-nav"
          className="absolute inset-x-0 top-full h-[calc(100svh-72px)] overflow-y-auto border-t border-[var(--border)] bg-[var(--ivory)] px-6 py-10 text-[var(--ink)] lg:hidden"
        >
          <nav aria-label="Mobile">
            <ul>
              {NAV_LINKS.map((l) => (
                <li key={l.href} className="border-b border-[var(--border)]">
                  <a
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className="display block py-5 text-[2rem]"
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <SmartLink
            href={WORKSPACE_URL}
            onClick={() => setOpen(false)}
            className="mt-10 inline-flex min-h-[52px] w-full items-center justify-center bg-[var(--ink)] px-6 text-[0.8125rem] font-semibold tracking-[0.04em] text-[var(--ivory)]"
          >
            Launch Workspace
          </SmartLink>
        </div>
      )}
    </header>
  );
}
