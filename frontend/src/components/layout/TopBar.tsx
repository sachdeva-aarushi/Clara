import { NotificationBell } from "@/components/layout/NotificationBell";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { InfoIcon } from "@/components/shared/icons";
import { frontendEnv } from "@/lib/env";

export function TopBar() {
  return (
    <header className="no-print border-b border-[#E7E7E7] bg-[#FFFFFF] px-4 py-3 sm:px-6 lg:px-8 print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <img
            src="/clara-logo.png"
            alt="Clara"
            className="h-5 w-5 object-contain lg:hidden"
          />
          <span className="font-medium text-[#7A7A7A]">Workspace</span>
          <span aria-hidden="true" className="text-[#E7E7E7]">
            /
          </span>
          <span className="font-semibold text-[#141414]">
            {frontendEnv.tenantName}
          </span>
          <StatusBadge variant="black" label="Enterprise Tenant" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {frontendEnv.demoMode ? (
            <StatusBadge
              variant="orange"
              showDot
              label={
                <span className="inline-flex items-center gap-1">
                  <InfoIcon className="h-3 w-3" />
                  <span>Synthetic demo data</span>
                </span>
              }
            />
          ) : null}
          <span className="text-xs text-[#7A7A7A]">
            Evidence-grounded review
          </span>
          <NotificationBell />
        </div>
      </div>
    </header>
  );
}
