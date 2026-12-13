import Link from "next/link";
import { PageHeader } from "@/components/shared";

export default function NotFound() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Workspace Navigation"
        stageVariant="black"
        title="Page Not Found"
        subtitle="The requested Clara workspace route does not exist."
      />
      <div className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-6 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)]">
        <p className="text-sm text-[#7A7A7A]">
          Return to the Hiring Operations Overview or select a stage from the
          left navigation rail.
        </p>
        <div className="mt-4">
          <Link
            href="/overview"
            className="inline-flex items-center rounded-full bg-[#141414] px-4 py-2 text-xs font-medium text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#141414]"
          >
            Go to Overview
          </Link>
        </div>
      </div>
    </div>
  );
}
