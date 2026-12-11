import Link from "next/link";
import { PageHeader } from "@/components/shared";
import { ArrowRightIcon, InfoIcon } from "@/components/shared/icons";

export default function NotFound() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Route Not Found"
        stageVariant="warning"
        title="Workspace route unavailable"
        subtitle="The requested page does not exist in the Clara Hiring Integrity Workspace."
      />

      <section className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#CBD5E1] bg-[#F8FAFC] text-[#183B63]">
            <InfoIcon className="h-5 w-5" />
          </div>
          <div className="space-y-3">
            <h2 className="font-serif text-lg font-normal text-[#0F172A]">
              Available workspace views
            </h2>
            <p className="max-w-2xl text-sm leading-6 text-[#526987]">
              Use the navigation rail or return to the Overview to inspect live
              backend readiness and navigate through Clara&apos;s four hiring
              integrity stages.
            </p>
            <div className="pt-1">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#183B63] bg-[#183B63] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#152F4D]"
              >
                <span>Return to Overview</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
