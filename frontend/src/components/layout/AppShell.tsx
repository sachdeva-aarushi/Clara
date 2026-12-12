import type { ReactNode } from "react";
import { SidebarNav } from "@/components/layout/SidebarNav";
import { TalkToClaraWidget } from "@/components/layout/TalkToClaraWidget";
import { TopBar } from "@/components/layout/TopBar";

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F6F6F6] text-[#141414] lg:flex-row print:block print:bg-[#FFFFFF]">
      <SidebarNav />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:p-0">
          <div className="mx-auto w-full max-w-6xl print:max-w-none">{children}</div>
        </main>
      </div>
      <TalkToClaraWidget />
    </div>
  );
}
