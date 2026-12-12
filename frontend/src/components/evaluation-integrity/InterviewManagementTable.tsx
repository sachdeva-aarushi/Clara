"use client";

import { useState, type ChangeEvent } from "react";
import { StatusBadge } from "@/components/shared";
import { UploadIcon } from "@/components/shared/icons";
import type { InterviewDetailResponse } from "@/types/api";

interface InterviewManagementTableProps {
  interviews: InterviewDetailResponse[];
  onUploadAudio: (interviewId: string, file: File) => Promise<void>;
}

const ALLOWED_EXTENSIONS = [".mp3", ".wav", ".m4a"];
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

export function InterviewManagementTable({
  interviews,
  onUploadAudio,
}: InterviewManagementTableProps) {
  const [uploadTargetId, setUploadTargetId] = useState<string>(
    interviews[0]?.id ?? ""
  );
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadError(null);
    setUploadSuccess(null);

    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      setUploadError("Only MP3, WAV, and M4A interview recordings are allowed.");
      return;
    }
    if (file.size === 0) {
      setUploadError("Selected audio file is empty.");
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setUploadError("Audio file exceeds the 15 MB upload limit.");
      return;
    }

    const targetId = uploadTargetId || interviews[0]?.id;
    if (!targetId) {
      setUploadError("No interview record selected for upload.");
      return;
    }

    setIsUploading(true);
    try {
      await onUploadAudio(targetId, file);
      setUploadSuccess(`Uploaded ${file.name} and linked to interview record.`);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Audio upload failed."
      );
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <section
      aria-labelledby="interview-mgmt-heading"
      className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="interview-mgmt-heading"
            className="text-base font-semibold text-[#141414]"
          >
            Interview Management &amp; Audio Upload
          </h2>
          <p className="mt-0.5 text-xs text-[#7A7A7A]">
            Manage candidate interviews, upload MP3/WAV/M4A recordings (max 15 MB), and track analysis status
          </p>
        </div>

        {interviews.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={uploadTargetId || interviews[0]?.id || ""}
              onChange={(e) => setUploadTargetId(e.target.value)}
              aria-label="Select candidate interview for audio upload"
              className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1.5 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
            >
              {interviews.map((iv) => (
                <option key={iv.id} value={iv.id}>
                  {iv.candidate.display_name} — {iv.role_title}
                </option>
              ))}
            </select>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#141414] px-4 py-1.5 text-xs font-medium text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#EF6131]">
              <UploadIcon className="h-3.5 w-3.5" />
              <span>{isUploading ? "Uploading..." : "Upload Interview"}</span>
              <input
                type="file"
                accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4"
                onChange={handleFileSelect}
                disabled={isUploading}
                className="sr-only"
              />
            </label>
          </div>
        ) : null}
      </div>

      {uploadError ? (
        <p className="mt-3 rounded-xl border border-[#EF6131]/40 bg-[#FFF5F2] px-3.5 py-2 text-xs text-[#EF6131]">
          {uploadError}
        </p>
      ) : null}
      {uploadSuccess ? (
        <p className="mt-3 rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] px-3.5 py-2 text-xs font-medium text-[#141414]">
          {uploadSuccess}
        </p>
      ) : null}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E7E7E7] text-[11px] font-semibold tracking-wider text-[#7A7A7A] uppercase">
              <th className="px-3 py-2.5">Candidate</th>
              <th className="px-3 py-2.5">Position</th>
              <th className="px-3 py-2.5">Interviewer</th>
              <th className="px-3 py-2.5">Date</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">Analysis Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E7E7]">
            {interviews.map((iv) => (
              <tr key={iv.id} className="hover:bg-[#F6F6F6]/70">
                <td className="px-3 py-3 font-semibold text-[#141414]">
                  {iv.candidate.display_name}
                  <div className="text-[11px] font-normal text-[#7A7A7A]">
                    {iv.candidate.candidate_code}
                  </div>
                </td>
                <td className="px-3 py-3 text-[#141414]">{iv.role_title}</td>
                <td className="px-3 py-3 text-[#7A7A7A]">
                  {iv.evaluations[0]?.evaluator_name ?? "Panel Pending"}
                </td>
                <td className="px-3 py-3 text-[#7A7A7A]">
                  {new Date(iv.created_at).toLocaleDateString()}
                </td>
                <td className="px-3 py-3">
                  <StatusBadge
                    variant={
                      iv.status === "analyzed"
                        ? "black"
                        : iv.status === "transcribed"
                          ? "orange"
                          : "neutral"
                    }
                    label={iv.status}
                  />
                </td>
                <td className="px-3 py-3">
                  <StatusBadge
                    variant={
                      iv.extracted_evidence.length > 0 ? "ok" : "neutral"
                    }
                    label={
                      iv.extracted_evidence.length > 0
                        ? `${iv.extracted_evidence.length} evidence items`
                        : "Pending Analysis"
                    }
                    showDot
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
