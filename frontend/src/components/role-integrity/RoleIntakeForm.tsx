"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { ErrorBanner, LoadingState } from "@/components/shared";
import { FileTextIcon, UploadIcon } from "@/components/shared/icons";
import { SAMPLE_NORTHSTAR_ROLE } from "@/components/role-integrity/sampleJd";
import type { RoleAuditRequest } from "@/types/api";

interface RoleIntakeFormProps {
  isSubmitting: boolean;
  error: { code?: string; message: string; detail?: string | null } | null;
  onSubmit: (payload: RoleAuditRequest) => Promise<void>;
  onClearError: () => void;
}

export function RoleIntakeForm({
  isSubmitting,
  error,
  onSubmit,
  onClearError,
}: RoleIntakeFormProps) {
  const [title, setTitle] = useState("");
  const [roleFamily, setRoleFamily] = useState("");
  const [seniority, setSeniority] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localValidationError, setLocalValidationError] = useState<string | null>(
    null
  );

  function handleLoadSample() {
    onClearError();
    setLocalValidationError(null);
    setTitle(SAMPLE_NORTHSTAR_ROLE.title);
    setRoleFamily(SAMPLE_NORTHSTAR_ROLE.roleFamily);
    setSeniority(SAMPLE_NORTHSTAR_ROLE.seniority);
    setJobDescription(SAMPLE_NORTHSTAR_ROLE.jobDescription);
    setSelectedFile(null);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    onClearError();
    setLocalValidationError(null);
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!file.name.toLowerCase().endsWith(".txt")) {
      setLocalValidationError("Only plain-text .txt files are supported.");
      setSelectedFile(null);
      event.target.value = "";
      return;
    }

    setSelectedFile(file);
    try {
      const previewText = await file.text();
      setJobDescription(previewText);
    } catch {
      setLocalValidationError("Unable to read the selected .txt file.");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onClearError();
    setLocalValidationError(null);

    if (title.trim().length < 2) {
      setLocalValidationError("Enter a role title (at least 2 characters).");
      return;
    }
    if (roleFamily.trim().length < 2) {
      setLocalValidationError("Enter a role family (at least 2 characters).");
      return;
    }
    if (seniority.trim().length < 2) {
      setLocalValidationError("Enter a seniority level (at least 2 characters).");
      return;
    }
    if (!selectedFile && jobDescription.trim().length < 50) {
      setLocalValidationError(
        "Paste a job description of at least 50 characters or upload a .txt file."
      );
      return;
    }

    await onSubmit({
      title: title.trim(),
      role_family: roleFamily.trim(),
      seniority: seniority.trim(),
      job_description: jobDescription.trim(),
      file: selectedFile,
    });
  }

  return (
    <div className="space-y-4">
      {error ? (
        <ErrorBanner
          title={
            error.code === "CONFIGURATION_ERROR"
              ? "Groq AI Provider Not Configured"
              : "Role Audit Could Not Complete"
          }
          code={error.code}
          message={error.message}
          detail={
            error.code === "CONFIGURATION_ERROR"
              ? "Configure GROQ_API_KEY and AI_PROVIDER=groq in backend/.env, then retry. Clara will never fabricate AI audit results when the provider is unavailable."
              : error.detail
          }
        />
      ) : null}

      {localValidationError ? (
        <ErrorBanner
          title="Check Role Input"
          code="VALIDATION_ERROR"
          message={localValidationError}
        />
      ) : null}

      {isSubmitting ? (
        <LoadingState
          label="Auditing job description with Groq"
          description="Extracting requirements, flagging vague or inflated criteria, verifying verbatim source spans, and drafting competency rubric."
        />
      ) : null}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#CBD5E1] pb-4">
          <div>
            <h2 className="font-serif text-lg font-normal text-[#0F172A]">
              New Job Description Audit
            </h2>
            <p className="mt-1 text-xs text-[#526987]">
              Submit a pasted or .txt job description for Northstar Technologies.
              Every finding will link back to exact source wording.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLoadSample}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#183B63] transition-colors hover:border-[#183B63] hover:bg-[#FFFFFF] disabled:opacity-50"
          >
            <FileTextIcon className="h-3.5 w-3.5" />
            <span>Load Sample Northstar JD</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <label
              htmlFor="role-title"
              className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
            >
              Role Title
            </label>
            <input
              id="role-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Senior Software Engineer"
              disabled={isSubmitting}
              className="w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#526987]/70 focus:border-[#183B63] focus:outline-none disabled:bg-[#F8FAFC]"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="role-family"
              className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
            >
              Role Family
            </label>
            <input
              id="role-family"
              type="text"
              value={roleFamily}
              onChange={(e) => setRoleFamily(e.target.value)}
              placeholder="e.g., Engineering"
              disabled={isSubmitting}
              className="w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#526987]/70 focus:border-[#183B63] focus:outline-none disabled:bg-[#F8FAFC]"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="role-seniority"
              className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
            >
              Stated Seniority
            </label>
            <input
              id="role-seniority"
              type="text"
              value={seniority}
              onChange={(e) => setSeniority(e.target.value)}
              placeholder="e.g., Senior (L5)"
              disabled={isSubmitting}
              className="w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#526987]/70 focus:border-[#183B63] focus:outline-none disabled:bg-[#F8FAFC]"
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="role-jd-text"
              className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
            >
              Job Description Text
            </label>
            <div className="flex items-center gap-2">
              {selectedFile ? (
                <span className="inline-flex items-center gap-2 rounded border border-[#0F766E]/30 bg-[#0F766E]/10 px-2 py-1 text-xs font-medium text-[#0F766E]">
                  <span>Uploaded: {selectedFile.name}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    className="underline hover:text-[#0F172A]"
                  >
                    Clear
                  </button>
                </span>
              ) : null}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#183B63]">
                <UploadIcon className="h-3.5 w-3.5 text-[#183B63]" />
                <span>Upload .txt</span>
                <input
                  type="file"
                  accept=".txt,text/plain"
                  onChange={(e) => void handleFileChange(e)}
                  disabled={isSubmitting}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <textarea
            id="role-jd-text"
            rows={12}
            value={jobDescription}
            onChange={(e) => {
              if (selectedFile) {
                setSelectedFile(null);
              }
              setJobDescription(e.target.value);
            }}
            placeholder="Paste the full job description here, or upload a UTF-8 .txt file..."
            disabled={isSubmitting}
            className="w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-3 font-sans text-sm leading-6 text-[#0F172A] placeholder:text-[#526987]/70 focus:border-[#183B63] focus:outline-none disabled:bg-[#F8FAFC]"
          />
          <p className="text-xs text-[#526987]">
            Synthetic demo workspace: do not submit confidential personal records.
          </p>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[#CBD5E1] pt-4">
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center justify-center rounded-md border border-[#183B63] bg-[#183B63] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#152F4D] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Running Role Audit..." : "Run Role Integrity Audit"}
          </button>
        </div>
      </form>
    </div>
  );
}
