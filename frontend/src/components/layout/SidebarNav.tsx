"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType, SVGProps } from "react";
import {
  BarChart3Icon,
  ClipboardCheckIcon,
  FileCheckIcon,
  FileTextIcon,
  LayoutDashboardIcon,
  ShieldCheckIcon,
} from "@/components/shared/icons";

interface NavItem {
  label: string;
  href: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}

const NAV_ITEMS: ReadonlyArray<NavItem> = [
  {
    label: "Overview",
    href: "/",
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
];

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <aside
      aria-label="Workspace navigation"
      className="no-print w-full shrink-0 border-b border-[#CBD5E1] bg-[#FFFFFF] lg:flex lg:min-h-screen lg:w-64 lg:flex-col lg:border-r lg:border-b-0 print:hidden"
    >
      <div className="flex items-center gap-3 border-b border-[#CBD5E1] px-5 py-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#183B63] bg-[#183B63] text-white">
          <ShieldCheckIcon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <Link
            href="/"
            className="block font-serif text-lg leading-tight font-normal tracking-tight text-[#152F4D]"
          >
            Clara
          </Link>
          <p className="truncate text-xs text-[#526987]">
            Hiring Integrity Workspace
          </p>
        </div>
      </div>

      <nav className="flex gap-1 overflow-x-auto px-3 py-3 lg:flex-1 lg:flex-col lg:overflow-x-visible lg:px-3 lg:py-4">
        {NAV_ITEMS.map((item) => {
          const active = isRouteActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-[#183B63] text-white shadow-xs hover:bg-[#152F4D]"
                  : "text-[#0F172A] hover:bg-[#F8FAFC] hover:text-[#183B63]"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active ? "text-white" : "text-[#526987]"
                }`}
              />
              <span className="whitespace-nowrap">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="hidden border-t border-[#CBD5E1] bg-[#F8FAFC] px-5 py-3.5 lg:block">
        <p className="text-[11px] font-semibold tracking-wide text-[#526987] uppercase">
          Assurance Boundary
        </p>
        <p className="mt-1 text-xs leading-5 text-[#526987]">
          Review layer for human-approved hiring decisions. No automated
          candidate ranking or selection.
        </p>
      </div>
    </aside>
  );
}
