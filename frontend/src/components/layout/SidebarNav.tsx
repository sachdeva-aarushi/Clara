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
];

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/overview") {
    return pathname === "/overview";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <aside
      aria-label="Workspace navigation"
      className="no-print w-full shrink-0 border-b border-[#E7E7E7] bg-[#FFFFFF] lg:flex lg:min-h-screen lg:w-64 lg:flex-col lg:border-r lg:border-b-0 print:hidden"
    >
      <div className="flex items-center gap-3 border-b border-[#E7E7E7] px-5 py-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#141414] text-white shadow-[0_6px_16px_-4px_rgba(20,20,20,0.25)]">
          <ShieldCheckIcon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <Link
            href="/overview"
            className="block text-lg leading-tight font-semibold tracking-tight text-[#141414]"
          >
            Clara
          </Link>
          <p className="truncate text-xs text-[#7A7A7A]">
            Hiring Integrity Workspace
          </p>
        </div>
      </div>

      <nav className="flex gap-1.5 overflow-x-auto px-3 py-3 lg:flex-1 lg:flex-col lg:overflow-x-visible lg:px-3.5 lg:py-5">
        {NAV_ITEMS.map((item) => {
          const active = isRouteActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium transition-all duration-200 ${
                active
                  ? "bg-[#141414] text-white shadow-[0_8px_20px_-6px_rgba(20,20,20,0.32)]"
                  : "text-[#141414] hover:bg-[#F6F6F6]"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active ? "text-[#141414]" : "text-[#7A7A7A]"
                }`}
              />
              <span className="whitespace-nowrap">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="hidden border-t border-[#E7E7E7] bg-[#F6F6F6] px-5 py-4 lg:block">
        <p className="text-[11px] font-semibold tracking-wide text-[#7A7A7A] uppercase">
          Assurance Boundary
        </p>
        <p className="mt-1 text-xs leading-5 text-[#7A7A7A]">
          Review layer for human-approved hiring decisions. No automated
          candidate ranking or selection.
        </p>
      </div>
    </aside>
  );
}
