"use client";

import { WORKSPACE_URL } from "../../lib/marketing-config";
import { Shell, SmartLink } from "./shared";

const PLATFORM = [
  { label: "Role Integrity", href: "#role-integrity" },
  { label: "Evaluation Integrity", href: "#evaluation-integrity" },
  { label: "Decision Transparency", href: "#decision-transparency" },
  { label: "Workforce Equity", href: "#workforce-equity" },
];

const MORE = [
  { label: "FAQ", href: "#faq" },
  { label: "Responsible AI", href: "#accountability" },
  { label: "Open Workspace", href: WORKSPACE_URL },
];

function Column({
  title,
  links,
}: {
  title: string;
  links: { label: string; href: string }[];
}) {
  return (
    <nav aria-label={title}>
      <h3 className="text-[0.75rem] font-semibold uppercase tracking-[0.22em] text-[var(--graphite)]">
        {title}
      </h3>
      <ul className="mt-6 space-y-3">
        {links.map((l) => (
          <li key={l.label}>
            <SmartLink
              href={l.href}
              className="text-[0.9375rem] underline decoration-transparent decoration-2 underline-offset-[6px] transition-colors hover:decoration-[var(--orange)]"
            >
              {l.label}
            </SmartLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="overflow-hidden bg-[var(--ivory)] text-[var(--ink)]">
      <Shell className="pt-20 md:pt-28">
        <div className="grid gap-14 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="display text-[1.75rem] tracking-[0.34em]">CLARA</p>
            <p className="mt-6 max-w-[30rem] text-[0.9375rem] leading-[1.7] text-[var(--graphite)]">
              An independent hiring-integrity and accountability layer. Clara helps
              organizations examine role requirements, candidate evaluations and
              workforce outcomes. People remain responsible for every decision.
            </p>
          </div>
          <div className="md:col-span-3 md:col-start-7">
            <Column title="Platform" links={PLATFORM} />
          </div>
          <div className="md:col-span-3">
            <Column title="More" links={MORE} />
          </div>
        </div>
        <div className="mt-20 flex flex-col justify-between gap-4 border-t border-[var(--border)] py-6 text-[0.8125rem] text-[var(--graphite)] sm:flex-row">
          <p>Clara does not determine that discrimination has legally occurred.</p>
          <p>Findings are prompts for human investigation.</p>
        </div>
      </Shell>
      <p
        aria-hidden="true"
        className="display -mb-[0.2em] select-none text-center text-[clamp(6rem,26vw,28rem)] leading-[0.8] tracking-[0.06em] text-[var(--ink)]"
      >
        CLARA
      </p>
    </footer>
  );
}
