"use client";

import { useState } from "react";
import { StatusBadge } from "@/components/shared";
import { InfoIcon, Volume2Icon } from "@/components/shared/icons";

interface DemoAudioPlayerProps {
  audioUrl: string | null;
  candidateName: string;
}

export function DemoAudioPlayer({
  audioUrl,
  candidateName,
}: DemoAudioPlayerProps) {
  const [failedAudioUrl, setFailedAudioUrl] = useState<string | null>(null);

  const hasValidAudio = Boolean(audioUrl) && failedAudioUrl !== audioUrl;

  if (!hasValidAudio || !audioUrl) {
    return (
      <div
        role="status"
        className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-[#0F172A]">
            <InfoIcon className="h-4 w-4 shrink-0 text-[#526987]" />
            <span>
              Synthetic demo audio unavailable — using verified reference
              transcript
            </span>
          </div>
          <StatusBadge variant="neutral" label="Transcript-First Mode" />
        </div>
        <p className="mt-1 pl-6 text-xs text-[#526987]">
          No playable audio asset was detected for {candidateName}. Transcript
          editing, competency evidence extraction, and evaluator comparison
          operate directly on the verified reference transcript.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-[#0F172A]">
          <Volume2Icon className="h-4 w-4 shrink-0 text-[#183B63]" />
          <span>Synthetic Demo Audio — {candidateName}</span>
        </div>
        <StatusBadge variant="teal" label="Audio Asset Present" />
      </div>
      <audio
        controls
        preload="metadata"
        src={audioUrl}
        onError={() => setFailedAudioUrl(audioUrl)}
        className="h-9 w-full"
      >
        Your browser does not support audio playback.
      </audio>
      <p className="text-[11px] text-[#526987]">
        Synthetic demo playback only. Competence is assessed strictly from the
        verified transcript below, never from voice pitch, accent, or tone.
      </p>
    </div>
  );
}
