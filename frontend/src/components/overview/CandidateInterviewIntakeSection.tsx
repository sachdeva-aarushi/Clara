"use client";

import Link from "next/link";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  createInterview,
  listInterviews,
  listRoles,
  transcribeInterviewAudio,
  uploadInterviewAudio,
  uploadInterviewResume,
} from "@/lib/api/client";
import { StatusBadge } from "@/components/shared";
import { UploadIcon } from "@/components/shared/icons";
import type { InterviewDetailResponse, RoleSummary } from "@/types/api";

interface CandidateInterviewIntakeSectionProps {
  onInterviewCreated?: () => void;
}

export function CandidateInterviewIntakeSection({
  onInterviewCreated,
}: CandidateInterviewIntakeSectionProps) {
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [interviews, setInterviews] = useState<InterviewDetailResponse[]>([]);

  const [candidateName, setCandidateName] = useState("");
  const [candidateId, setCandidateId] = useState("");
  const [roleId, setRoleId] = useState("");
  const [department, setDepartment] = useState("");
  const [interviewerName, setInterviewerName] = useState("");
  const [interviewRound, setInterviewRound] = useState("Technical Panel");
  const [interviewDate, setInterviewDate] = useState("");
  const [remarks, setRemarks] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([listRoles(), listInterviews()])
      .then(([rolesRes, ivRes]) => {
        if (!active) return;
        setRoles(rolesRes.items);
        if (rolesRes.items.length > 0) {
          setRoleId(rolesRes.items[0].id);
        }
        setInterviews(ivRes.items);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function refreshInterviews() {
    const res = await listInterviews();
    setInterviews(res.items);
  }

  function handleResumeSelect(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setResumeFile(f);
  }

  function handleAudioSelect(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setAudioFile(f);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!candidateName.trim() || !roleId) {
      setError("Candidate name and job position are required.");
      return;
    }
    setSubmitting(true);
    try {
      setStatusMessage("Creating candidate & interview record...");
      let saved = await createInterview({
        role_id: roleId,
        candidate: {
          display_name: candidateName.trim(),
          candidate_code: candidateId.trim() || null,
          qualifications_summary: "Uploaded via Overview Candidate & Interview Intake.",
        },
        department: department.trim() || null,
        interviewer_name: interviewerName.trim() || null,
        interview_round: interviewRound.trim() || null,
        scheduled_at: interviewDate ? new Date(interviewDate).toISOString() : null,
        remarks: remarks.trim() || null,
      });

      if (resumeFile) {
        setStatusMessage(`Storing resume ${resumeFile.name}...`);
        saved = await uploadInterviewResume(saved.id, resumeFile);
      }
      if (audioFile) {
        setStatusMessage(`Uploading recording ${audioFile.name}...`);
        saved = await uploadInterviewAudio(saved.id, audioFile);
        setStatusMessage("Transcribing audio via Groq Speech-to-Text...");
        saved = await transcribeInterviewAudio(saved.id);
      }

      setCandidateName("");
      setCandidateId("");
      setDepartment("");
      setInterviewerName("");
      setInterviewDate("");
      setRemarks("");
      setResumeFile(null);
      setAudioFile(null);
      setStatusMessage(`Added ${saved.candidate.display_name} (${saved.processing_stage}).`);
      await refreshInterviews();
      onInterviewCreated?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to upload interview data."
      );
      setStatusMessage(null);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="candidate-intake-heading"
      className="space-y-5 rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-6 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E7E7] pb-4">
        <div>
          <h2
            id="candidate-intake-heading"
            className="text-base font-bold text-[#141414]"
          >
            Candidate &amp; Interview Intelligence
          </h2>
          <p className="mt-0.5 text-xs text-[#7A7A7A]">
            Upload candidate resumes (PDF/DOCX), interview audio (MP3/WAV/M4A), and evaluator remarks for dynamic evaluation
          </p>
        </div>

        <Link
          href="/evaluation-integrity"
          className="rounded-full bg-[#141414] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#333333]"
        >
          Analyse Interviews →
        </Link>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#141414] bg-[#F6F6F6] px-4 py-3 text-xs font-medium text-[#141414]"
        >
          {error}
        </div>
      ) : null}

      {statusMessage ? (
        <div className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] px-4 py-2.5 text-xs font-medium text-[#141414]">
          {statusMessage}
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <input
          type="text"
          required
          value={candidateName}
          onChange={(e) => setCandidateName(e.target.value)}
          placeholder="Candidate Name *"
          className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141414]"
        />
        <input
          type="text"
          value={candidateId}
          onChange={(e) => setCandidateId(e.target.value)}
          placeholder="Candidate ID (Optional)"
          className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141414]"
        />
        <select
          value={roleId}
          onChange={(e) => setRoleId(e.target.value)}
          className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141414]"
        >
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.title} (Rubric v{r.rubric_version})
            </option>
          ))}
        </select>
        <input
          type="text"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          placeholder="Department"
          className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141414]"
        />
        <input
          type="text"
          value={interviewerName}
          onChange={(e) => setInterviewerName(e.target.value)}
          placeholder="Interviewer Name"
          className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141414]"
        />
        <input
          type="text"
          value={interviewRound}
          onChange={(e) => setInterviewRound(e.target.value)}
          placeholder="Interview Round"
          className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141414]"
        />
        <input
          type="datetime-local"
          value={interviewDate}
          onChange={(e) => setInterviewDate(e.target.value)}
          className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141414]"
        />
        <input
          type="text"
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="Interviewer Remarks"
          className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141414]"
        />

        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#141414] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-semibold text-[#141414]">
            <UploadIcon className="h-3.5 w-3.5" />
            <span>{resumeFile ? `Resume: ${resumeFile.name}` : "Upload Resume (PDF)"}</span>
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md"
              onChange={handleResumeSelect}
              className="sr-only"
            />
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#141414] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-semibold text-[#141414]">
            <UploadIcon className="h-3.5 w-3.5" />
            <span>{audioFile ? `Audio: ${audioFile.name}` : "Upload Audio (MP3/WAV/M4A)"}</span>
            <input
              type="file"
              accept=".mp3,.wav,.m4a"
              onChange={handleAudioSelect}
              className="sr-only"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="ml-auto rounded-full bg-[#141414] px-5 py-2 text-xs font-semibold text-white hover:bg-[#333333] disabled:opacity-50"
          >
            {submitting ? "Uploading..." : "Add Candidate & Interview"}
          </button>
        </div>
      </form>

      {/* Compact Overview of Uploaded Interviews */}
      {interviews.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-[#E7E7E7]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F6F6] text-[10px] font-semibold uppercase text-[#7A7A7A]">
              <tr>
                <th className="px-3 py-2">Candidate</th>
                <th className="px-3 py-2">Position</th>
                <th className="px-3 py-2">Resume</th>
                <th className="px-3 py-2">Audio</th>
                <th className="px-3 py-2">Processing Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E7E7]">
              {interviews.slice(0, 6).map((iv) => (
                <tr key={iv.id}>
                  <td className="px-3 py-2 font-semibold text-[#141414]">
                    {iv.candidate.display_name}
                  </td>
                  <td className="px-3 py-2 text-[#7A7A7A]">{iv.role_title}</td>
                  <td className="px-3 py-2 text-[#141414]">
                    {iv.resume_filename ?? "None"}
                  </td>
                  <td className="px-3 py-2 text-[#141414]">
                    {iv.audio_url ? "Attached" : "None"}
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge
                      variant={
                        iv.processing_stage === "analysis_complete"
                          ? "black"
                          : "neutral"
                      }
                      label={iv.processing_stage.replaceAll("_", " ")}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
