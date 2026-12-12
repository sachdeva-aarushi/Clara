"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#F6F6F6] p-6 font-sans text-[#141414]">
        <div className="w-full max-w-lg rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-6 shadow-[0_14px_34px_-12px_rgba(20,20,20,0.12)]">
          <h1 className="text-xl font-semibold text-[#141414]">
            Clara Workspace Error
          </h1>
          <p className="mt-2 text-sm text-[#7A7A7A]">
            {error.message || "A critical application error occurred."}
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-4 rounded-full bg-[#141414] px-4 py-2 text-xs font-medium text-white hover:bg-[#EF6131]"
          >
            Reload Workspace
          </button>
        </div>
      </body>
    </html>
  );
}
