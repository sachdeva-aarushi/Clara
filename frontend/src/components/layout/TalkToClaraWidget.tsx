"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import type { PageContextType } from "@/types/api";

function resolvePageContext(pathname: string): PageContextType {
  if (pathname.startsWith("/role-integrity")) return "role_integrity";
  if (pathname.startsWith("/evaluation-integrity")) return "evaluation_integrity";
  if (pathname.startsWith("/decision-records")) return "decision_records";
  if (pathname.startsWith("/workforce-equity")) return "workforce_equity";
  return "overview";
}

export interface OpenClaraDetail {
  question?: string;
  autoSend?: boolean;
  recordId?: string | null;
  recordType?: "role" | "interview" | "decision_record" | "finding" | null;
}

export function openTalkToClara(detail?: OpenClaraDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<OpenClaraDetail>("clara:open", { detail }));
}

/**
 * Listens for programmatic `clara:open` events (e.g. "Discuss with Clara" buttons)
 * and routes cleanly to `/talk-to-clara` with the pending prompt stored in sessionStorage.
 */
export function TalkToClaraWidget() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    function onClaraOpen(event: Event) {
      const custom = event as CustomEvent<OpenClaraDetail | undefined>;
      const pageContext = resolvePageContext(pathname);
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(
          "clara_pending_prompt",
          JSON.stringify({
            question: custom.detail?.question ?? "",
            autoSend: Boolean(custom.detail?.autoSend),
            pageContext,
            recordId: custom.detail?.recordId ?? null,
            recordType: custom.detail?.recordType ?? null,
          })
        );
      }
      router.push("/talk-to-clara");
    }

    window.addEventListener("clara:open", onClaraOpen);
    return () => window.removeEventListener("clara:open", onClaraOpen);
  }, [pathname, router]);

  return null;
}
