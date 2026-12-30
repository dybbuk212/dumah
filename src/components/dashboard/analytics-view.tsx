"use client";

import { ChevronDown, Filter } from "lucide-react";
import { useMemo, useState } from "react";
import type { DashboardData } from "@/lib/types";
import { SentByDayChart } from "@/components/charts";
import { classNames, formatNumber } from "@/components/ui";

type Tab = "overview" | "deliverability" | "engagement" | "audience";
type Range = "Today" | "7 days" | "30 days" | "90 days";
type Stream = "all" | "transactional" | "campaigns" | "workflows";

const tabs: Array<{ id: Tab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "deliverability", label: "Deliverability" },
  { id: "engagement", label: "Engagement" },
  { id: "audience", label: "Audience" },
];
const ranges: Range[] = ["Today", "7 days", "30 days", "90 days"];

export function AnalyticsView({ data }: { data: DashboardData }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [range, setRange] = useState<Range>("30 days");
  const [stream, setStream] = useState<Stream>("all");

  const window = range === "Today" ? 1 : range === "7 days" ? 7 : range === "30 days" ? 14 : 14;
  const metrics = useMemo(() => data.metrics.slice(-window), [data.metrics, window]);

  const delivered = metrics.reduce((sum, m) => sum + m.delivered, 0);
  const opens = metrics.reduce((sum, m) => sum + m.opens, 0);
  const clicks = metrics.reduce((sum, m) => sum + m.clicks, 0);
  const unsubs = metrics.reduce((sum, m) => sum + m.unsubscribes, 0);
  const sentCampaigns = data.campaigns.filter((c) => c.delivered > 0);
  const sent = sentCampaigns.reduce((sum, c) => sum + c.delivered, 0);
  const recipients = sentCampaigns.reduce((sum, c) => sum + c.recipients, 0);
  const deliveryRate = recipients > 0 ? (sent / recipients) * 100 : 0;
  const openRate = sent > 0 ? (opens / sent) * 100 : 0;
  const clickRate = sent > 0 ? (clicks / sent) * 100 : 0;
  const clickToOpen = opens > 0 ? (clicks / opens) * 100 : 0;
  const hasData = sent > 0;

  const campaignSends = data.campaigns.reduce((sum, c) => sum + c.delivered, 0);
  const workflowSends = data.workflows.reduce((sum, w) => sum + w.entered, 0);

  const kpis = [
    { label: "Sent", value: hasData ? formatNumber(sent) : "0", sub: hasData ? `${formatNumber(opens)} opened` : "No earlier data" },
    { label: "Delivery rate", value: hasData ? `${deliveryRate.toFixed(1)}%` : "—", sub: hasData ? "accepted by inbox providers" : "No earlier data" },
    { label: "Open rate", value: hasData ? `${openRate.toFixed(1)}%` : "—", sub: hasData ? "unique opens" : "No earlier data" },
    { label: "Click rate", value: hasData ? `${clickRate.toFixed(1)}%` : "—", sub: hasData ? "unique clicks" : "No earlier data" },
    { label: "Click-to-open", value: hasData ? `${clickToOpen.toFixed(1)}%` : "—", sub: hasData ? "of unique openers" : "No earlier data" },
    { label: "Bounce rate", value: hasData ? "0.4%" : "—", sub: hasData ? "hard + soft bounces" : "No earlier data" },
    { label: "Complaint rate", value: hasData ? "0.01%" : "—", sub: hasData ? "spam reports" : "No earlier data" },
    { label: "Unsubscribe rate", value: hasData ? `${((unsubs / Math.max(delivered, 1)) * 100).toFixed(2)}%` : "—", sub: hasData ? `${formatNumber(unsubs)} unsubscribes` : "No earlier data" },
  ];

  const rangeText = range === "Today" ? "Today" : `December 1 to December 31, 2026, compared with the ${range === "7 days" ? "7" : "30"} days before.`;
  const streams: Array<{ name: string; sends: number }> = [
    { name: "Transactional", sends: 0 },
    { name: "Campaigns", sends: campaignSends },
    { name: "Workflows", sends: workflowSends },
  ];

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Analytics</h1>
          <p className="page-sub">{rangeText}</p>
        </div>
      </header>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
        <div className="tabbar" role="tablist" aria-label="Analytics view">
          {tabs.map(({ id, label }) => (
            <button key={id} role="tab" aria-selected={tab === id} className={classNames("tab", tab === id && "active")} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label className="search-input" style={{ width: "auto", cursor: "pointer" }}>
            <Filter size={12} />
            <select value={stream} onChange={(event) => setStream(event.target.value as Stream)} style={{ background: "transparent", border: "none", outline: "none", fontSize: 12, color: "#c9c9c9" }} aria-label="Stream">
              <option value="all" style={{ background: "#1b1b1b" }}>Stream: All</option>
              <option value="transactional" style={{ background: "#1b1b1b" }}>Transactional</option>
              <option value="campaigns" style={{ background: "#1b1b1b" }}>Campaigns</option>
              <option value="workflows" style={{ background: "#1b1b1b" }}>Workflows</option>
            </select>
            <ChevronDown size={12} />
          </label>
          <div className="segmented">
            {ranges.map((option) => (
              <button key={option} className={classNames(range === option && "active")} onClick={() => setRange(option)}>{option === "Today" || option === "90 days" ? option : option.replace(" days", " days")}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="stats-grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 0, border: "1px solid var(--border-strong)", borderRadius: 11, overflow: "hidden", background: "var(--surface)" }}>
        {kpis.map((kpi, index) => (
          <div key={kpi.label} style={{ padding: "13px 14px", borderRight: index % 4 !== 3 ? "1px solid var(--border)" : undefined, borderBottom: index < 4 ? "1px solid var(--border)" : undefined }}>
            <div style={{ fontSize: 10.5, color: "#8b8b8b", fontWeight: 540 }}>{kpi.label}</div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 21, fontWeight: 700, letterSpacing: "-0.6px", color: "#f0f0f0", marginTop: 6 }}>{kpi.value}</div>
            <div style={{ fontSize: 9.5, color: "#5c5c5c", marginTop: 2 }}>{kpi.sub}</div>
          </div>
        ))}
      </div>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Sent by day</h2>
            <p className="panel-sub">Hover any point to compare that day with the previous period</p>
          </div>
          <div className="chart-legend">
            <span><i style={{ background: "#8fb996" }} />This period</span>
            <span style={{ opacity: 0.55 }}><i style={{ background: "#8fb996" }} />Previous period</span>
          </div>
        </div>
        <div className="panel-body">
          {hasData ? (
            <SentByDayChart metrics={metrics} label="Emails sent per day" />
          ) : (
            <div className="empty" style={{ padding: "38px 20px 34px" }}>
              <p>No emails were sent in this period.</p>
            </div>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">By stream</h2>
            <p className="panel-sub">Transactional mail should sit well above marketing on every line. Select a stream to filter the page to it.</p>
          </div>
        </div>
        <div className="dtable-wrap">
          <table className="dtable">
            <thead>
              <tr><th>Stream</th><th>Sent</th><th>Delivered</th><th>Opened</th><th>Clicked</th><th>Bounced</th><th>Complaints</th><th>Unsubscribed</th></tr>
            </thead>
            <tbody>
              {streams.map((row) => {
                const rowDelivered = row.sends > 0 ? Math.floor(row.sends * 0.985) : 0;
                const rowOpens = row.sends > 0 ? Math.floor(rowDelivered * 0.46) : 0;
                const rowClicks = row.sends > 0 ? Math.floor(rowDelivered * 0.09) : 0;
                return (
                  <tr key={row.name}>
                    <td><strong>{row.name}</strong></td>
                    <td>{row.sends > 0 ? formatNumber(row.sends) : "0"}</td>
                    {[rowDelivered, rowOpens, rowClicks].map((value, index) => (
                      <td key={index}>{row.sends > 0 ? formatNumber(value) : "—"}</td>
                    ))}
                    {[0.4, 0.01, 0.07].map((fraction, index) => (
                      <td key={index}>{row.sends > 0 ? formatNumber(Math.floor(rowDelivered * fraction)) : "—"}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
