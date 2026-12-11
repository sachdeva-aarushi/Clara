import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout";
import "./globals.css";

export const metadata: Metadata = {
  title: "Clara — Hiring Integrity Workspace",
  description:
    "Evidence-grounded hiring integrity and workforce equity assurance workspace for Northstar Technologies.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#F1F5F9] font-sans text-[#0F172A]">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
