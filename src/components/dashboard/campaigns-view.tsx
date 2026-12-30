"use client";

import {
  ArrowRight,
  Copy,
  LayoutGrid,
  List,
  Megaphone,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { Campaign, CampaignStatus, DashboardData } from "@/lib/types";
import { apiRequest } from "@/lib/client";
import { Avatar, StatusPill, classNames, formatDate, relativeTime } from "@/components/ui";
import { CampaignSendPanel } from "@/components/dashboard/campaign-send";

type Notify = (message: string, tone?: "success" | "error") => void;

const statusOptions: Array<{ value: "all" | CampaignStatus; label: string }> = [
  { value: "all", label: "All statuses" },
  { value: "sent", label: "Sent" },
  { value: "active", label: "Active" },
  { value: "scheduled", label: "Scheduled" },
  { value: "draft", label: "Draft" },
];

export function CampaignsView({
  data,
  notify,
  onRefresh,
  onCreateCampaign,
  onEditCampaign,
}: {
  data: DashboardData;
  notify: Notify;
  onRefresh: () => Promise<void>;
  onCreateCampaign: () => void;
  onEditCampaign: (campaign: Campaign) => void;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | CampaignStatus>("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [menu, setMenu] = useState<number | null>(null);

  const filtered = useMemo(
    () => data.campaigns.filter((campaign) => {
      const matchesStatus = status === "all" || campaign.status === status;
      const matchesQuery = `${campaign.name} ${campaign.subject}`.toLowerCase().includes(query.toLowerCase());
      return matchesStatus && matchesQuery;
    }),
    [data.campaigns, query, status],
  );

  async function duplicateCampaign(campaign: Campaign) {
    try {
      await apiRequest("/api/campaigns", {
        method: "POST",
        body: JSON.stringify({ name: `${campaign.name} (copy)`, subject: campaign.subject, audience: campaign.audience, content: campaign.content, status: "draft" }),
      });
      await onRefresh();
      notify("Campaign duplicated as a draft.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
    setMenu(null);
  }

  async function deleteCampaign(campaign: Campaign) {
    try {
      await apiRequest(`/api/campaigns/${campaign.id}`, { method: "DELETE" });
      await onRefresh();
      notify("Campaign deleted.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
    setMenu(null);
  }

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Campaigns</h1>
          <p className="page-sub">One-off emails sent to a list of contacts. {data.campaigns.length} total</p>
        </div>
        <button className="btn btn-primary" onClick={onCreateCampaign}><Plus size={14} />Create campaign</button>
      </header>

      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <label className="search-input" style={{ flex: 1, minWidth: 220 }}>
          <Search size={13} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search campaigns…" aria-label="Search campaigns" />
        </label>
        <label className="search-input" style={{ cursor: "pointer" }}>
          <select value={status} onChange={(event) => setStatus(event.target.value as "all" | CampaignStatus)} style={{ background: "transparent", border: "none", outline: "none", fontSize: 12, color: "#c9c9c9" }} aria-label="Filter by status">
            {statusOptions.map((option) => <option key={option.value} value={option.value} style={{ background: "#1b1b1b" }}>Status: {option.label}</option>)}
          </select>
        </label>
        <div className="segmented" role="group" aria-label="Toggle view">
          <button className={classNames(view === "grid" && "active")} onClick={() => setView("grid")} aria-label="Grid view"><LayoutGrid size={13} /></button>
          <button className={classNames(view === "list" && "active")} onClick={() => setView("list")} aria-label="List view"><List size={13} /></button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <section className="panel">
          <div className="empty">
            <div className="empty-icon"><Megaphone size={19} strokeWidth={1.6} /></div>
            <h3>{query ? "No campaigns match your search" : "No campaigns yet"}</h3>
            <p>Create your first one-off email to a list of your contacts.</p>
            <div className="empty-actions">
              <button className="btn btn-primary" onClick={onCreateCampaign}><Plus size={14} />Create campaign<ArrowRight size={13} /></button>
            </div>
          </div>
        </section>
      ) : view === "grid" ? (
        <div className="template-grid">
          {filtered.map((campaign) => (
            <article key={campaign.id} className="campaign-card">
              <button className="campaign-card-body" onClick={() => onEditCampaign(campaign)} style={{ cursor: "pointer" }}>
                <div className="campaign-card-top">
                  <div style={{ minWidth: 0 }}>
                    <h3>{campaign.name}</h3>
                    <p className="subject">{campaign.subject}</p>
                  </div>
                  <StatusPill status={campaign.status} />
                </div>
              </button>
              <CampaignSendPanel campaign={campaign} notify={notify} onChanged={onRefresh} />
              <div className="campaign-card-foot">
                <Avatar name={campaign.audience} size="sm" />
                <span style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  <strong>{campaign.audience}</strong> · Edited {relativeTime(campaign.updatedAt)}
                </span>
                <span style={{ position: "relative" }}>
                  <button className="icon-btn" aria-label="Campaign actions" onClick={() => setMenu(menu === campaign.id ? null : campaign.id)}><MoreHorizontal size={15} /></button>
                  {menu === campaign.id && (
                    <div className="project-menu" style={{ top: "100%", left: "auto", right: 0, width: 180 }}>
                      <button className="project-menu-item" onClick={() => onEditCampaign(campaign)}><Pencil size={13} />Edit</button>
                      <button className="project-menu-item" onClick={() => duplicateCampaign(campaign)}><Copy size={13} />Duplicate</button>
                      <button className="project-menu-item" onClick={() => deleteCampaign(campaign)} style={{ color: "#ff8f8f" }}><Trash2 size={13} />Delete</button>
                    </div>
                  )}
                </span>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="panel">
          <div className="dtable-wrap">
            <table className="dtable">
              <thead><tr><th>Campaign</th><th>Status</th><th>Audience</th><th>Delivered</th><th>Edited</th><th style={{ width: 40 }} /></tr></thead>
              <tbody>
                {filtered.map((campaign) => (
                  <tr key={campaign.id} onClick={() => onEditCampaign(campaign)} style={{ cursor: "pointer" }}>
                    <td><strong>{campaign.name}</strong><span className="row-muted" style={{ display: "block" }}>{campaign.subject}</span></td>
                    <td><StatusPill status={campaign.status} /></td>
                    <td className="row-muted">{campaign.audience}</td>
                    <td className="row-muted">{campaign.delivered > 0 ? campaign.delivered.toLocaleString() : "—"}</td>
                    <td className="row-muted">{formatDate(campaign.updatedAt)}</td>
                    <td style={{ textAlign: "right" }}>
                      <button className="icon-btn" aria-label="Delete campaign" onClick={(event) => { event.stopPropagation(); void deleteCampaign(campaign); }}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
