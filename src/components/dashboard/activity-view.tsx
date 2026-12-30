"use client";

import { Activity as ActivityIcon, Globe, Mail, Send, UserPlus, Workflow, ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import type { DashboardData } from "@/lib/types";
import { StatusPill, classNames, relativeTime } from "@/components/ui";

type Filter = "all" | "campaign" | "contact" | "workflow" | "domain";
const filters: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "campaign", label: "Email" },
  { id: "contact", label: "Contacts" },
  { id: "workflow", label: "Workflows" },
  { id: "domain", label: "Domains" },
];
const icons = { campaign: Send, contact: UserPlus, workflow: Workflow, domain: Globe } as const;

export function ActivityView({ data }: { data: DashboardData }) {
  const [filter, setFilter] = useState<Filter>("all");
  const filtered = useMemo(
    () => data.activities.filter((activity) => filter === "all" || activity.type === filter),
    [data.activities, filter],
  );

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Activity</h1>
          <p className="page-sub">Every email, event and workflow run in this project, newest first. Open a row for the details.</p>
        </div>
      </header>

      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {filters.map(({ id, label }) => (
          <button key={id} className={classNames("pill", filter === id && "pill-sent")} onClick={() => setFilter(id)} style={{ cursor: "pointer", fontSize: 11, padding: "6px 12px" }}>
            {label}
            <ChevronDown size={11} />
          </button>
        ))}
      </div>

      <section className="panel">
        {filtered.length === 0 ? (
          <div className="empty">
            <div className="empty-icon"><ActivityIcon size={19} strokeWidth={1.6} /></div>
            <h3>No activity yet</h3>
            <p>Emails, events and workflow runs show up here as they happen.</p>
          </div>
        ) : (
          filtered.map((activity) => {
            const Icon = icons[activity.type] ?? Mail;
            return (
              <div className="activity-item" key={activity.id}>
                <span className="activity-icon"><Icon size={15} strokeWidth={1.7} /></span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: "#dcdcdc", fontWeight: 560 }}>{activity.title}</div>
                  <div style={{ fontSize: 10.5, color: "#6f6f6f", marginTop: 2 }}>{activity.detail}</div>
                </div>
                <StatusPill status={activity.type === "domain" ? "verified" : "sent"} />
                <time style={{ fontSize: 10.5, color: "#5c5c5c", whiteSpace: "nowrap" }}>{relativeTime(activity.createdAt)}</time>
              </div>
            );
          })
        )}
        <div style={{ borderTop: "1px solid var(--border)", padding: "12px", textAlign: "center" }}>
          <button className="btn btn-ghost btn-sm" onClick={() => undefined}>Look further back than 90 days</button>
        </div>
      </section>
    </>
  );
}
