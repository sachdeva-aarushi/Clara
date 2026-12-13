"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ComponentType, type SVGProps } from "react";
import { NotificationBell } from "@/components/layout/NotificationBell";
import {
  BarChart3Icon,
  ClipboardCheckIcon,
  FileCheckIcon,
  FileTextIcon,
  LayoutDashboardIcon,
  SparklesIcon,
  XIcon,
} from "@/components/shared/icons";

interface NavItem {
  label: string;
  href: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}

const NAV_ITEMS: ReadonlyArray<NavItem> = [
  {
    label: "Overview",
    href: "/overview",
    icon: LayoutDashboardIcon,
  },
  {
    label: "Role Integrity",
    href: "/role-integrity",
    icon: FileCheckIcon,
  },
  {
    label: "Evaluation Integrity",
    href: "/evaluation-integrity",
    icon: ClipboardCheckIcon,
  },
  {
    label: "Decision Records",
    href: "/decision-records",
    icon: FileTextIcon,
  },
  {
    label: "Workforce Equity",
    href: "/workforce-equity",
    icon: BarChart3Icon,
  },
  {
    label: "Talk to Clara",
    href: "/talk-to-clara",
    icon: SparklesIcon,
  },
];

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/overview") {
    return pathname === "/overview";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      {/* Top Monochrome Bar with Hamburger Menu & Clara Branding */}
      <header className="no-print sticky top-0 z-40 flex h-14 w-full items-center justify-between border-b border-[#262626] bg-[#141414] px-4 text-white sm:px-6 print:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white transition-colors hover:bg-white/15"
          >
            {menuOpen ? (
              <XIcon className="h-4 w-4" />
            ) : (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M4 7h16" />
                <path d="M4 12h16" />
                <path d="M4 17h16" />
              </svg>
            )}
          </button>

          <Link href="/overview" className="flex items-center gap-2.5">
            <img
              src="/clara-logo.png"
              alt="Clara logo"
              className="h-7 w-7 rounded-md bg-white p-0.5 object-contain"
            />
            <span className="text-sm font-semibold tracking-[0.18em] uppercase text-white">
              Clara
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/talk-to-clara"
            className="hidden rounded-full border border-white/20 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white hover:text-[#141414] sm:inline-flex"
          >
            Talk to Clara
          </Link>
          <NotificationBell />
        </div>
      </header>

      {/* Floating Black Hamburger Navigation Drawer (Pathly-style) */}
      {menuOpen ? (
        <>
          <div
            aria-hidden="true"
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 z-40 bg-black/25 print:hidden"
          />
          <aside
            aria-label="Workspace navigation"
            className="no-print fixed left-4 top-16 z-50 w-64 rounded-2xl border border-[#262626] bg-[#141414] p-3 text-white shadow-[0_24px_48px_rgba(0,0,0,0.35)] print:hidden"
          >
            <nav className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const active = isRouteActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                      active
                        ? "bg-[#FFFFFF] text-[#141414] shadow-sm"
                        : "text-white/85 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-[#141414]" : "text-white/75"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
        </>
      ) : null}
    </>
  );
}
