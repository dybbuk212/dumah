"use client";

import { useState } from "react";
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
const rangeDays: Record<Range, number> = { Today: 1, "7 days": 7, "30 days": 30, "90 days": 90 };
const ranges = Object.keys(rangeDays) as Range[];

const chartFor = {
  overview: { field: "delivered", title: "Delivered per day", noun: "delivered" },
  deliverability: { field: "unsubscribes", title: "Unsubscribes per day", noun: "unsubscribes" },
  engagement: { field: "opens", title: "Opens per day", noun: "opens" },
  audience: { field: "contacts", title: "New contacts per day", noun: "new contacts" },
} as const;

const percent = (part: number, whole: number, digits = 1) =>
  whole > 0 ? `${((part / whole) * 100).toFixed(digits)}%` : "—";

const longDate = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export function AnalyticsView({ data }: { data: DashboardData }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [range, setRange] = useState<Range>("30 days");
  const [stream, setStream] = useState<Stream>("all");

  const metrics = data.metrics.slice(-rangeDays[range]);
  const total = (field: "delivered" | "opens" | "clicks" | "contacts" | "unsubscribes") =>
    metrics.reduce((sum, metric) => sum + metric[field], 0);
  const delivered = total("delivered");
  const opens = total("opens");
  const clicks = total("clicks");
  const unsubscribes = total("unsubscribes");
  const newContacts = total("contacts");
  const hasData = metrics.length > 0;

  const all = {
    delivered: { label: "Delivered", value: formatNumber(delivered), sub: "in this period" },
    opens: { label: "Opens", value: formatNumber(opens), sub: "in this period" },
    clicks: { label: "Clicks", value: formatNumber(clicks), sub: "in this period" },
    openRate: { label: "Open rate", value: percent(opens, delivered), sub: "opens / delivered" },
    clickRate: { label: "Click rate", value: percent(clicks, delivered), sub: "clicks / delivered" },
    clickToOpen: { label: "Click-to-open", value: percent(clicks, opens), sub: "clicks / opens" },
    bounce: { label: "Bounce rate", value: "—", sub: "not tracked yet" },
    complaint: { label: "Complaint rate", value: "—", sub: "not tracked yet" },
    unsubscribeRate: { label: "Unsubscribe rate", value: percent(unsubscribes, delivered, 2), sub: `${formatNumber(unsubscribes)} unsubscribes` },
    newContacts: { label: "New contacts", value: formatNumber(newContacts), sub: "in this period" },
    totalContacts: { label: "Total contacts", value: formatNumber(data.contacts.length), sub: "today" },
  };
  const kpis = {
    overview: [all.delivered, all.openRate, all.clickRate, all.clickToOpen, all.bounce, all.complaint, all.unsubscribeRate, all.newContacts],
    deliverability: [all.delivered, all.bounce, all.complaint, all.unsubscribeRate],
    engagement: [all.opens, all.clicks, all.openRate, all.clickRate],
    audience: [all.totalContacts, all.newContacts, all.unsubscribeRate, all.delivered],
  }[tab];

  // Only campaigns record per-stream totals. Everything else stays blank, not estimated.
  const sent = data.campaigns.filter((campaign) => campaign.delivered > 0);
  const campaignTotal = (field: "recipients" | "delivered" | "opens" | "clicks") =>
    sent.length ? formatNumber(sent.reduce((sum, campaign) => sum + campaign[field], 0)) : "—";
  const blank = ["—", "—", "—", "—"];
  const streams = [
    { id: "transactional", name: "Transactional", values: blank },
    { id: "campaigns", name: "Campaigns", values: [campaignTotal("recipients"), campaignTotal("delivered"), campaignTotal("opens"), campaignTotal("clicks")] },
    { id: "workflows", name: "Workflows", values: blank },
  ].filter((row) => stream === "all" || row.id === stream);

  const chart = chartFor[tab];

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Analytics</h1>
          <p className="page-sub">
            {hasData
              ? `${longDate(metrics[0].day)} to ${longDate(metrics[metrics.length - 1].day)} · ${metrics.length} ${metrics.length === 1 ? "day" : "days"} of data`
              : "No sending data has been recorded yet."}
          </p>
        </div>
      </header>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
        <div className="tabbar" role="tablist" aria-label="Analytics view">
          {tabs.map(({ id, label }) => (
            <button key={id} role="tab" aria-selected={tab === id} className={classNames("tab", tab === id && "active")} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        <div className="segmented">
          {ranges.map((option) => (
            <button key={option} className={classNames(range === option && "active")} aria-pressed={range === option} onClick={() => setRange(option)}>{option}</button>
          ))}
        </div>
      </div>

      <div className="stats-grid">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="stat-card">
            <div className="stat-top"><span>{kpi.label}</span></div>
            <div className="stat-value">{hasData || kpi.label === "Total contacts" ? kpi.value : "—"}</div>
            <div className="stat-sub">{hasData ? kpi.sub : "no data yet"}</div>
          </div>
        ))}
      </div>

      <section className="panel">
        <div className="panel-header"><h2 className="panel-title">{chart.title}</h2></div>
        <div className="panel-body">
          {hasData ? (
            <SentByDayChart metrics={metrics} field={chart.field} noun={chart.noun} label={chart.title} />
          ) : (
            <div className="empty" style={{ padding: "38px 20px 34px" }}><p>Charts appear after the first delivery events arrive.</p></div>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">By stream</h2>
            <p className="panel-sub">Totals to date. A dash means that figure isn&rsquo;t recorded yet.</p>
          </div>
          <select className="select" style={{ width: 160 }} value={stream} onChange={(event) => setStream(event.target.value as Stream)} aria-label="Filter table by stream">
            <option value="all">All streams</option>
            <option value="transactional">Transactional</option>
            <option value="campaigns">Campaigns</option>
            <option value="workflows">Workflows</option>
          </select>
        </div>
        <div className="dtable-wrap">
          <table className="dtable">
            <thead>
              <tr><th>Stream</th><th>Sent</th><th>Delivered</th><th>Opened</th><th>Clicked</th></tr>
            </thead>
            <tbody>
              {streams.map((row) => (
                <tr key={row.id}>
                  <td><strong>{row.name}</strong></td>
                  {row.values.map((value, index) => <td key={index}>{value}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
