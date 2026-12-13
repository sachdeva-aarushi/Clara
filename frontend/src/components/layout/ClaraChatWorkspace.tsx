"use client";

import { useMotionValue } from "framer-motion";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { HeroBackdrop } from "@/components/marketing/HeroBackdrop";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ArrowRightIcon } from "@/components/shared/icons";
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

const SUGGESTED_PROMPTS = [
  {
    label: "Gender Representation",
    question:
      "How is gender representation distributed across our engineering department, and are there any noticeable gaps between junior and senior positions?",
  },
  {
    label: "Pay Equity",
    question:
      "Are there any significant salary differences between male and female employees working at comparable levels and in similar roles? Highlight any patterns that need investigation.",
  },
  {
    label: "Hiring Trends",
    question:
      "Over the last six months, have we observed any differences in hiring outcomes between male and female candidates? Are there stages in the recruitment process where these differences become more apparent?",
  },
  {
    label: "Leadership Representation",
    question:
      "What percentage of leadership positions in our organization are held by women? How does this compare with overall workforce representation?",
  },
  {
    label: "Top Equity Concerns",
    question:
      "Based on our hiring, compensation, and promotion data, what are the three biggest potential gender-equity concerns our organization should investigate?",
  },
];

function nextMsgId(prefix: string): string {
  return `${prefix}-${globalThis.crypto.randomUUID()}`;
}

export function ClaraChatWorkspace() {
  const zeroProgress = useMotionValue(0);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [activeContext, setActiveContext] =
    useState<PageContextType>("workforce_equity");
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [activeRecordType, setActiveRecordType] = useState<
    "role" | "interview" | "decision_record" | "finding" | null
  >(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  async function askQuestion(
    promptText: string,
    ctx?: PageContextType,
    recId?: string | null,
    recType?: "role" | "interview" | "decision_record" | "finding" | null
  ) {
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
        page_context: ctx ?? activeContext,
        record_id: recId !== undefined ? recId : activeRecordId,
        record_type: recType !== undefined ? recType : activeRecordType,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId("clara"),
          role: "clara",
          text: response.answer,
          citations: response.citations,
        },
      ]);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Unable to reach Clara contextual intelligence.";
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId("err"),
          role: "clara",
          text: msg,
          isError: true,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = window.sessionStorage.getItem("clara_pending_prompt");
    if (!raw) return;
    window.sessionStorage.removeItem("clara_pending_prompt");
    queueMicrotask(() => {
      try {
        const parsed = JSON.parse(raw) as {
          question?: string;
          autoSend?: boolean;
          pageContext?: PageContextType;
          recordId?: string | null;
          recordType?: "role" | "interview" | "decision_record" | "finding" | null;
        };
        if (parsed.pageContext) {
          setActiveContext(parsed.pageContext);
        }
        if (parsed.recordId) {
          setActiveRecordId(parsed.recordId);
        }
        if (parsed.recordType) {
          setActiveRecordType(parsed.recordType);
        }
        if (parsed.question?.trim()) {
          if (parsed.autoSend) {
            void askQuestion(
              parsed.question,
              parsed.pageContext,
              parsed.recordId ?? null,
              parsed.recordType ?? null
            );
          } else {
            setQuestion(parsed.question);
          }
        }
      } catch {
        // ignore invalid session payload
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void askQuestion(question);
  }

  return (
    <div className="fixed inset-0 top-14 z-10 overflow-hidden bg-[#0A0A0A] text-white">
      {/* 3D Terrain Graph Backdrop */}
      <div className="pointer-events-none absolute inset-0 opacity-85">
        <HeroBackdrop progress={zeroProgress} monochromeDark />
      </div>

      {/* Subtle Dark Radial Vignette for Text Readability */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(10,10,10,0.45)_0%,rgba(10,10,10,0.85)_100%)]"
      />

      <div className="relative z-10 flex h-full flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-5xl space-y-6">
          {messages.length === 0 ? (
            <div className="space-y-6 text-center">
              <div className="space-y-2.5">
                <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  Hi, I am Clara, your workforce integrity agent.
                </h1>
                <p className="mx-auto max-w-xl text-sm text-white/70">
                  Ask about job descriptions, candidate evaluation comparisons,
                  decision records, or aggregate workforce equity across
                  persisted records.
                </p>
              </div>

              <div className="mx-auto grid max-h-[34vh] w-full max-w-3xl grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {SUGGESTED_PROMPTS.map(({ label, question: prompt }) => (
                  <button
                    key={label}
                    type="button"
                    disabled={isSending}
                    onClick={() => void askQuestion(prompt)}
                    className="rounded-xl border border-white/20 bg-[#141414]/85 px-4 py-3 text-left text-xs text-white transition-colors hover:border-white hover:bg-white hover:text-[#141414] disabled:opacity-50 sm:last:col-span-2"
                  >
                    <span className="block font-semibold">{label}</span>
                    <span className="mt-1 block opacity-75">{prompt}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-h-[60vh] space-y-4 overflow-y-auto rounded-[20px] border border-white/15 bg-[#141414]/35 p-5 shadow-[0_20px_50px_rgba(0,0,0,0.5)] sm:max-h-[min(68vh,720px)]">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-2xl p-4 text-xs leading-6 ${
                    msg.role === "user"
                      ? "ml-10 bg-white text-[#141414]"
                      : "mr-6 border border-white/15 bg-[#1C1C1C] text-white"
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider opacity-70">
                      {msg.role === "user" ? "You" : "Clara"}
                    </span>
                    {msg.meta ? (
                      <StatusBadge variant="neutral" label={msg.meta} />
                    ) : null}
                  </div>
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                  {msg.citations && msg.citations.length > 0 ? (
                    <div className="mt-3 space-y-1.5 border-t border-white/15 pt-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
                        Referenced Records
                      </p>
                      {msg.citations.map((cit, idx) => (
                        <div
                          key={`${cit.source_type}-${cit.record_id}-${idx}`}
                          className="rounded-xl border border-white/15 bg-[#141414] px-3 py-2 text-[11px]"
                        >
                          <p className="font-semibold text-white">
                            {cit.label}
                          </p>
                          <p className="mt-0.5 text-white/70">{cit.excerpt}</p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}

              {isSending ? (
                <div className="mr-6 rounded-2xl border border-white/15 bg-[#1C1C1C] p-4 text-xs text-white/70">
                  Inspecting persisted records...
                </div>
              ) : null}
              {messages.some((message) => message.isError) && !isSending ? (
                <div className="rounded-xl border border-white/15 bg-[#141414]/70 p-3">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-white/60">
                    Try a suggested question
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTED_PROMPTS.map(({ label, question: prompt }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => void askQuestion(prompt)}
                        className="rounded-full border border-white/20 px-3 py-1.5 text-[11px] text-white hover:border-white hover:bg-white hover:text-[#141414]"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <div ref={bottomRef} />
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 rounded-2xl border border-white/20 bg-[#141414]/55 p-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.45)] focus-within:border-white"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask Clara anything about your workforce or hiring integrity..."
              className="flex-1 bg-transparent px-3 py-2 text-sm text-white placeholder:text-white/50 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSending || !question.trim()}
              aria-label="Send message to Clara"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#141414] transition-colors hover:bg-[#E7E7E7] disabled:opacity-40"
            >
              <ArrowRightIcon className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
