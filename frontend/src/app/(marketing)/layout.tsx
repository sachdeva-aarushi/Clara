import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./marketing.css";

export const metadata: Metadata = {
  title: "Clara | AI hiring-integrity agent",
  description:
    "Clara helps organizations examine role requirements, candidate evaluations and workforce outcomes through evidence-led analysis and human review.",
};

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
