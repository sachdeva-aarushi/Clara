"use client";

import { EmptyState, StatusBadge } from "@/components/shared";
import { ArrowRightIcon, SearchIcon } from "@/components/shared/icons";
import type { RoleManagementItem } from "@/types/api";

interface RoleManagementSectionProps {
  roles: RoleManagementItem[];
  priorityQueue: RoleManagementItem[];
  selectedRoleId: string | null;
  searchQuery: string;
  statusFilter: string;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: string) => void;
  onSelectRole: (roleId: string) => void;
}

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function RoleManagementSection({
  roles,
  priorityQueue,
  selectedRoleId,
  searchQuery,
  statusFilter,
  onSearchChange,
  onStatusFilterChange,
  onSelectRole,
}: RoleManagementSectionProps) {
  const query = searchQuery.trim().toLowerCase();

  const filteredRoles = roles.filter((role) => {
    if (statusFilter && role.status !== statusFilter) return false;
    if (!query) return true;
    return (
      role.title.toLowerCase().includes(query) ||
      role.department.toLowerCase().includes(query) ||
      role.job_family.toLowerCase().includes(query) ||
      role.hiring_manager.toLowerCase().includes(query)
    );
  });

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Job Description Management Table */}
      <section
        aria-labelledby="jd-management-heading"
        className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] xl:col-span-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="jd-management-heading"
              className="text-base font-semibold text-[#141414]"
            >
              Job Description Management
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7A7A]">
              Searchable inventory of role briefs, rubric status, and integrity priority
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7A7A7A]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search roles or managers..."
                aria-label="Search job descriptions"
                className="w-48 rounded-full border border-[#E7E7E7] bg-[#F6F6F6] py-1.5 pr-3 pl-8 text-xs text-[#141414] placeholder:text-[#7A7A7A] focus:border-[#141414] focus:bg-[#FFFFFF] focus:outline-none sm:w-56"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              aria-label="Filter by status"
              className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1.5 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Needs Review">Needs Review</option>
              <option value="Approved">Approved</option>
              <option value="Published">Published</option>
            </select>
          </div>
        </div>

        {filteredRoles.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No job descriptions match filters"
              description="Audit a new job description or clear your search/status filter."
            />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E7E7] text-[11px] font-semibold tracking-wider text-[#7A7A7A] uppercase">
                  <th className="px-3 py-2.5">Role Title</th>
                  <th className="px-3 py-2.5">Department / Family</th>
                  <th className="px-3 py-2.5">Seniority</th>
                  <th className="px-3 py-2.5">Hiring Manager</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Last Audited</th>
                  <th className="px-3 py-2.5">Integrity</th>
                  <th className="px-3 py-2.5">Priority</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E7E7]">
                {filteredRoles.map((role) => {
                  const isSelected = role.role_id === selectedRoleId;
                  return (
                    <tr
                      key={role.role_id}
                      onClick={() => onSelectRole(role.role_id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? "bg-[#F6F6F6]" : "hover:bg-[#F6F6F6]/70"
                      }`}
                    >
                      <td className="px-3 py-3 font-semibold text-[#141414]">
                        {role.title}
                        <div className="text-[11px] font-normal text-[#7A7A7A]">
                          Rubric v{role.rubric_version}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-[#141414]">
                        <div>{role.department}</div>
                        <div className="text-[11px] text-[#7A7A7A]">
                          {role.job_family}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-[#7A7A7A]">
                        {role.seniority}
                      </td>
                      <td className="px-3 py-3 text-[#7A7A7A]">
                        {role.hiring_manager}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge
                          variant={
                            role.status === "Published" || role.status === "Approved"
                              ? "black"
                              : role.status === "Needs Review"
                                ? "orange"
                                : "neutral"
                          }
                          label={role.status}
                        />
                      </td>
                      <td className="px-3 py-3 text-[#7A7A7A]">
                        {formatDate(role.last_audited_at)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge
                          variant={
                            role.integrity_status === "High Risk"
                              ? "critical"
                              : role.integrity_status === "Needs Review"
                                ? "warning"
                                : "ok"
                          }
                          label={role.integrity_status}
                          showDot
                        />
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge
                          variant={
                            role.priority === "High"
                              ? "critical"
                              : role.priority === "Medium"
                                ? "warning"
                                : "neutral"
                          }
                          label={role.priority}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Priority Review Queue */}
      <section
        aria-labelledby="priority-queue-heading"
        className="rounded-[18px] border border-[#141414] bg-[#FFFFFF] shadow-[0_12px_30px_-10px_rgba(20,20,20,0.12)] xl:col-span-4 overflow-hidden"
      >
        <div className="bg-[#141414] px-5 py-4 text-white">
          <div className="flex items-center justify-between gap-2">
            <h2 id="priority-queue-heading" className="text-base font-semibold">
              Priority Review Queue
            </h2>
            <span className="rounded-full bg-[#EF6131] px-2.5 py-0.5 text-[11px] font-semibold text-white">
              Clara Queue
            </span>
          </div>
          <p className="mt-1 text-xs text-[#D4D4D4]">
            Ranked by unresolved findings, severity, audit age, and active hiring urgency
          </p>
        </div>

        <div className="p-4">
          {priorityQueue.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#7A7A7A]">
              No roles in queue. Audit a job description to populate review priorities.
            </p>
          ) : (
            <ul className="space-y-3">
              {priorityQueue.slice(0, 5).map((item, idx) => (
                <li
                  key={item.role_id}
                  className="rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#EF6131] hover:bg-[#FFFFFF]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#141414] text-[11px] font-semibold text-white">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-semibold text-[#141414]">
                        {item.title}
                      </span>
                    </div>
                    <StatusBadge
                      variant={
                        item.priority === "High"
                          ? "critical"
                          : item.priority === "Medium"
                            ? "warning"
                            : "neutral"
                      }
                      label={item.priority}
                    />
                  </div>

                  <ul className="mt-2 space-y-1 pl-8 text-[11px] text-[#7A7A7A]">
                    {item.priority_reasons.map((reason) => (
                      <li key={reason} className="list-disc">
                        {reason}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-3 flex items-center justify-between pl-8">
                    <span className="text-[11px] font-medium text-[#7A7A7A]">
                      {item.open_finding_count} open / {item.finding_count} total
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectRole(item.role_id)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#141414] px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#EF6131]"
                    >
                      <span>Review JD</span>
                      <ArrowRightIcon className="h-3 w-3" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
