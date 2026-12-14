import type { ReactNode } from "react";
import { SidebarNav } from "@/components/layout/SidebarNav";
import { TalkToClaraWidget } from "@/components/layout/TalkToClaraWidget";
import { KeepAliveRoutes } from "@/components/layout/KeepAliveRoutes";

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#FFFFFF] text-[#141414] print:block print:bg-[#FFFFFF]">
      <SidebarNav />
      <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:p-0">
        <div className="mx-auto w-full max-w-6xl print:max-w-none">
          <KeepAliveRoutes>{children}</KeepAliveRoutes>
        </div>
      </main>
      <TalkToClaraWidget />
    </div>
  );
}
