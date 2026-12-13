"use client";

import { useRef, useState } from "react";
import { StatusBadge } from "@/components/shared";
import { InfoIcon, Volume2Icon } from "@/components/shared/icons";
import { frontendEnv } from "@/lib/env";

interface DemoAudioPlayerProps {
  audioUrl: string | null;
  audioFilename?: string | null;
  candidateName: string;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function DemoAudioPlayer({
  audioUrl,
  audioFilename,
  candidateName,
}: DemoAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [failedAudioUrl, setFailedAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const resolvedUrl =
    audioUrl && audioUrl.startsWith("/api/")
      ? `${frontendEnv.apiBaseUrl}${audioUrl}`
      : audioUrl;

  const hasValidAudio = Boolean(resolvedUrl) && failedAudioUrl !== resolvedUrl;

  function togglePlayback() {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
    } else {
      el.pause();
    }
  }

  if (!hasValidAudio || !resolvedUrl) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#141414]">
            <InfoIcon className="h-4 w-4 shrink-0 text-[#7A7A7A]" />
            <span>
              Synthetic audio asset not attached — using verified transcript
            </span>
          </div>
          <StatusBadge variant="neutral" label="Transcript-First Mode" />
        </div>
        <p className="mt-1.5 pl-6 text-xs leading-5 text-[#7A7A7A]">
          Upload an MP3, WAV, or M4A recording or use the verified reference
          transcript below for {candidateName}. Competency extraction and
          evaluator comparison never inspect voice pitch, accent, or tone.
        </p>
      </div>
    );
  }

  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div className="space-y-3 rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#141414]">
          <Volume2Icon className="h-4 w-4 shrink-0 text-[#141414]" />
          <span>
            {audioFilename
              ? `Recording — ${audioFilename}`
              : `Recording — ${candidateName}`}
          </span>
        </div>
        <StatusBadge variant="black" label="Audio Ready" showDot />
      </div>

      <audio
        ref={audioRef}
        preload="metadata"
        src={resolvedUrl}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onError={() => setFailedAudioUrl(resolvedUrl)}
        className="hidden"
      />

      <div className="flex items-center gap-3 rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2.5">
        <button
          type="button"
          onClick={togglePlayback}
          className="rounded-full bg-[#141414] px-3.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#141414]"
        >
          {isPlaying ? "Pause" : "Play"}
        </button>

        <div className="flex-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E7E7E7]">
            <div
              className="h-full rounded-full bg-[#141414] transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <span className="font-mono text-[11px] text-[#7A7A7A]">
          {formatDuration(currentTime)} / {formatDuration(duration)}
        </span>
      </div>

      <p className="text-[11px] text-[#7A7A7A]">
        Synthetic demo playback only. Competence is assessed strictly from the
        verified transcript, never from voice characteristics.
      </p>
    </div>
  );
}
