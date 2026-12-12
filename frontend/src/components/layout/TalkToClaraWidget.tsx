"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ShieldCheckIcon } from "@/components/shared/icons";
import { ApiClientError, chatWithClara } from "@/lib/api/client";
import type { AssistantCitation, PageContextType } from "@/types/api";

interface ChatMessage {
  id: string;
  role: "user" | "clara";
  text: string;
  citations?: AssistantCitation[];
  meta?: string;
  isError?: boolean;
}

function resolvePageContext(pathname: string): PageContextType {
  if (pathname.startsWith("/role-integrity")) return "role_integrity";
  if (pathname.startsWith("/evaluation-integrity")) return "evaluation_integrity";
  if (pathname.startsWith("/decision-records")) return "decision_records";
  if (pathname.startsWith("/workforce-equity")) return "workforce_equity";
  return "overview";
}

const CONTEXT_LABELS: Record<PageContextType, string> = {
  overview: "Hiring Operations Overview",
  role_integrity: "Role Integrity (Stage 1)",
  evaluation_integrity: "Evaluation Integrity (Stage 2)",
  decision_records: "Decision Records (Stage 3)",
  workforce_equity: "Workforce Equity & Intelligence",
};

const SUGGESTED_QUESTIONS: Record<PageContextType, string[]> = {
  overview: [
    "Why was this interview flagged?",
    "Why was this job description flagged?",
    "What workforce disparity requires attention?",
  ],
  role_integrity: [
    "Why was this job description flagged?",
    "What evidence supports this finding?",
    "Which criteria were marked vague or inflated?",
  ],
  evaluation_integrity: [
    "Why was this interview flagged?",
    "Which feedback statements were inconsistent?",
    "What happened during this interview?",
  ],
  decision_records: [
    "What evidence supports this finding?",
    "Which findings remain open before sign-off?",
    "What happened during this interview?",
  ],
  workforce_equity: [
    "What workforce disparity requires attention?",
    "Which cohorts are suppressed for privacy?",
    "Summarize the compensation and leadership findings.",
  ],
};

export interface OpenClaraDetail {
  question?: string;
  autoSend?: boolean;
}

export function openTalkToClara(detail?: OpenClaraDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<OpenClaraDetail>("clara:open", { detail }));
}

export function TalkToClaraWidget() {
  const pathname = usePathname();
  const pageContext = resolvePageContext(pathname);

  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const nextIdRef = useRef(0);

  function nextMsgId(prefix: string) {
    nextIdRef.current += 1;
    return `${prefix}-${nextIdRef.current}`;
  }

  async function askQuestion(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || isSending) return;

    const userMsg: ChatMessage = {
      id: nextMsgId("user"),
      role: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion("");
    setIsSending(true);

    try {
      const response = await chatWithClara({
        question: trimmed,
        page_context: pageContext,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId("clara"),
          role: "clara",
          text: response.answer,
          citations: response.citations,
          meta: "Evidence-Grounded Inspection",
        },
      ]);
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Unable to reach Clara contextual intelligence.";
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId("err"),
          role: "clara",
          text: message,
          isError: true,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void askQuestion(question);
  }

  useEffect(() => {
    function onClaraOpen(event: Event) {
      const custom = event as CustomEvent<OpenClaraDetail | undefined>;
      setOpen(true);
      const q = custom.detail?.question?.trim();
      if (q) {
        if (custom.detail?.autoSend) {
          void askQuestion(q);
        } else {
          setQuestion(q);
        }
      }
    }
    window.addEventListener("clara:open", onClaraOpen);
    return () => window.removeEventListener("clara:open", onClaraOpen);
  });

  return (
    <>
      {/* Persistent Floating Button on Right Side */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Talk to Clara"
        className="no-print fixed right-6 bottom-6 z-40 inline-flex items-center gap-2.5 rounded-full border border-[#141414] bg-[#141414] px-5 py-3 text-xs font-semibold text-white shadow-[0_14px_32px_-8px_rgba(20,20,20,0.4)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#EF6131] hover:border-[#EF6131] print:hidden"
      >
        <span className="h-2 w-2 rounded-full bg-[#EF6131]" aria-hidden="true" />
        <span>Talk to Clara</span>
      </button>

      {/* Enterprise Conversational Side Panel */}
      {open ? (
        <aside
          aria-label="Talk to Clara contextual assistant"
          className="no-print fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[#E7E7E7] bg-[#FFFFFF] shadow-[-16px_0_40px_-12px_rgba(20,20,20,0.2)] print:hidden"
        >
          <div className="flex items-center justify-between border-b border-[#E7E7E7] bg-[#141414] px-5 py-4 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EF6131] text-white">
                <ShieldCheckIcon className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">Talk to Clara</h2>
                <p className="text-[11px] text-[#D4D4D4]">
                  Gender Equity &amp; Integrity Inspector ·{" "}
                  {CONTEXT_LABELS[pageContext]}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full border border-white/20 px-3 py-1 text-xs text-white hover:bg-white/10"
            >
              Close
            </button>
          </div>

          <div className="border-b border-[#E7E7E7] bg-[#F6F6F6] px-5 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-[#7A7A7A] uppercase">
              Suggested Evidence Queries
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS[pageContext].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void askQuestion(prompt)}
                  disabled={isSending}
                  className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1 text-[11px] font-medium text-[#141414] transition-colors hover:border-[#EF6131] hover:text-[#EF6131] disabled:opacity-60"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {messages.length === 0 ? (
              <div className="rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4 text-xs leading-5 text-[#7A7A7A]">
                Ask Clara about flagged job descriptions, Daniel/Maya interview
                evidence, evaluator inconsistencies, decision records, or
                aggregate workforce patterns. Responses cite persisted database
                records only.
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-2xl p-4 text-xs leading-5 ${
                    msg.role === "user"
                      ? "ml-6 bg-[#141414] text-white"
                      : msg.isError
                        ? "border border-[#EF6131]/50 bg-[#FFF5F2] text-[#141414]"
                        : "mr-4 border border-[#E7E7E7] bg-[#F6F6F6] text-[#141414]"
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
                      {msg.role === "user"
                        ? "HR Reviewer"
                        : "Clara Integrity Inspector"}
                    </span>
                    {msg.meta ? (
                      <StatusBadge variant="neutral" label={msg.meta} />
                    ) : null}
                  </div>
                  <p className="whitespace-pre-wrap">{msg.text}</p>

                  {msg.citations && msg.citations.length > 0 ? (
                    <div className="mt-3 space-y-1.5 border-t border-[#E7E7E7] pt-2.5">
                      <p className="text-[10px] font-semibold text-[#7A7A7A] uppercase">
                        Supporting Evidence ({msg.citations.length})
                      </p>
                      {msg.citations.map((cit, idx) => (
                        <div
                          key={`${cit.record_id}-${idx}`}
                          className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] p-2.5"
                        >
                          <div className="flex items-center justify-between text-[10px] font-semibold text-[#EF6131]">
                            <span>{cit.label}</span>
                            <span className="text-[#7A7A7A]">
                              {cit.source_type}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] italic text-[#141414]">
                            &ldquo;{cit.excerpt}&rdquo;
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="border-t border-[#E7E7E7] bg-[#FFFFFF] p-4"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about evidence, findings, or records..."
                className="flex-1 rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-4 py-2 text-xs text-[#141414] placeholder:text-[#7A7A7A] focus:border-[#141414] focus:bg-[#FFFFFF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSending || question.trim().length < 3}
                className="rounded-full bg-[#141414] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#EF6131] disabled:opacity-50"
              >
                {isSending ? "..." : "Ask"}
              </button>
            </div>
          </form>
        </aside>
      ) : null}
    </>
  );
}
