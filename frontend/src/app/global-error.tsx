"use client";

import Link from "next/link";
import { useEffect } from "react";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error("Clara global error:", error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          backgroundColor: "#F1F5F9",
          color: "#0F172A",
          fontFamily: "Inter, Arial, sans-serif",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: "560px",
            backgroundColor: "#FFFFFF",
            border: "1px solid #CBD5E1",
            borderRadius: "6px",
            padding: "24px",
            boxShadow: "0 1px 2px rgba(15, 23, 42, 0.05)",
          }}
        >
          <p
            style={{
              margin: "0 0 8px 0",
              fontSize: "12px",
              fontWeight: 600,
              color: "#BE123C",
              textTransform: "uppercase",
              letterSpacing: "0.04em",
            }}
          >
            Clara Application Error
          </p>
          <h1
            style={{
              margin: "0 0 12px 0",
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontSize: "24px",
              fontWeight: 400,
              color: "#0F172A",
            }}
          >
            Unable to load workspace
          </h1>
          <p
            style={{
              margin: "0 0 16px 0",
              fontSize: "14px",
              lineHeight: 1.6,
              color: "#526987",
            }}
          >
            A root layout error prevented the Clara workspace from rendering.
            Retry loading the page or return to the workspace overview.
          </p>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={reset}
              style={{
                backgroundColor: "#183B63",
                color: "#FFFFFF",
                border: "1px solid #183B63",
                borderRadius: "6px",
                padding: "8px 14px",
                fontSize: "13px",
                fontWeight: 500,
                cursor: "pointer",
              }}
            >
              Reload workspace
            </button>
            <Link
              href="/"
              style={{
                backgroundColor: "#FFFFFF",
                color: "#0F172A",
                border: "1px solid #CBD5E1",
                borderRadius: "6px",
                padding: "8px 14px",
                fontSize: "13px",
                fontWeight: 500,
                textDecoration: "none",
              }}
            >
              Return to Overview
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
