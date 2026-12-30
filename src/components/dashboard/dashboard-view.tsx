"use client";

import {
  Activity,
  ArrowRight,
  Copy,
  Gauge,
  Globe,
  Mail,
  Send,
  TrendingUp,
  Users,
  Workflow,
  UserPlus,
} from "lucide-react";
import type { DashboardData } from "@/lib/types";
import { CONTACT_TOTAL } from "@/lib/types";
import { StatusPill, formatNumber, maskKey, relativeTime, classNames } from "@/components/ui";

export function greeting() {
  const hour = new Date().getHours();
  if (hour >= 23 || hour < 5) return "Working late";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const activityIcons = { campaign: Send, contact: UserPlus, workflow: Workflow, domain: Globe } as const;

export function DashboardHome({
  data,
  notify,
  onGoActivity,
  onCreateCampaign,
  onManageKeys,
  onAddDomain,
}: {
  data: DashboardData;
  notify: (message: string, tone?: "success" | "error") => void;
  onGoActivity: () => void;
  onCreateCampaign: () => void;
  onManageKeys: () => void;
  onAddDomain: () => void;
}) {
  const delivered = data.campaigns.reduce((sum, c) => sum + c.delivered, 0);
  const sentCampaigns = data.campaigns.filter((c) => c.delivered > 0);
  const sentTotal = sentCampaigns.reduce((sum, c) => sum + c.delivered, 0);
  const opens = sentCampaigns.reduce((sum, c) => sum + c.opens, 0);
  const deliveredRate = sentTotal > 0 ? (sentTotal / Math.max(sentCampaigns.reduce((s, c) => s + c.recipients, 0), 1)) * 100 : 0;
  const openRate = sentTotal > 0 ? (opens / sentTotal) * 100 : 0;
  const hasVerifiedDomain = data.domains.some((d) => d.status === "verified");
  const contactTotal = CONTACT_TOTAL + data.contacts.length;

  const copy = (text: string, label: string) => {
    void navigator.clipboard.writeText(text);
    notify(`${label} copied.`);
  };

  const stats = [
    { label: "Total contacts", value: formatNumber(contactTotal), icon: Users, sub: "across all segments", good: true },
    { label: "Emails sent", value: sentTotal > 0 ? formatNumber(sentTotal) : "0", icon: Send, sub: sentTotal > 0 ? "all-time, this project" : "No data yet" },
    { label: "Open rate", value: sentTotal > 0 ? `${openRate.toFixed(1)}%` : "0.0%", icon: TrendingUp, sub: sentTotal > 0 ? "unique opens / delivered" : "No data yet" },
    { label: "Deliverability", value: sentTotal > 0 ? `${deliveredRate.toFixed(1)}%` : "—", icon: Gauge, sub: sentTotal > 0 ? "delivered / recipients" : "No emails sent yet" },
  ];

  return (
    <>
      {!hasVerifiedDomain && (
        <div className="danger-banner">
          <div className="danger-banner-icon">
            <Globe size={16} />
          </div>
          <div className="danger-banner-text">
            <strong>Sending is paused for this project</strong>
            <span>Add and verify a domain to re-enable sending. You can still view your data, but nothing can be created or sent.</span>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onAddDomain}>View details</button>
        </div>
      )}

      <header className="page-header">
        <div>
          <h1 className="page-title">{greeting()}</h1>
          <p className="page-sub">{formatNumber(contactTotal)} contacts ready. Time to send something.</p>
        </div>
        <span className="quiet-pill"><span className="quiet-dot" />Quiet right now</span>
      </header>

      <div className="stats-grid">
        {stats.map(({ label, value, icon: Icon, sub, good }) => (
          <div className="stat-card" key={label}>
            <div className="stat-top">
              <span>{label}</span>
              <span className="stat-icon"><Icon size={13} strokeWidth={1.8} /></span>
            </div>
            <div className="stat-value">{value}</div>
            <div className={classNames("stat-sub", good && sentTotal === 0 && "good")}>{sub}</div>
          </div>
        ))}
      </div>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Recent activity</h2>
            <p className="panel-sub">Live feed of what&rsquo;s happening across your project</p>
          </div>
          <button className="text-link" onClick={onGoActivity}>View all <ArrowRight size={13} /></button>
        </div>
        {data.activities.length === 0 ? (
          <div className="empty">
            <div className="empty-icon"><Mail size={19} strokeWidth={1.6} /></div>
            <h3>Nothing has happened yet</h3>
            <p>Send your first email or trigger an event and you&rsquo;ll see it land here in real time.</p>
            <div className="empty-actions">
              <button className="btn btn-ghost btn-sm" onClick={onCreateCampaign}><Send size={13} />Create campaign</button>
            </div>
          </div>
        ) : (
          <div>
            {data.activities.slice(0, 6).map((activity) => {
              const Icon = activityIcons[activity.type] ?? Activity;
              return (
                <div className="activity-item" key={activity.id}>
                  <span className="activity-icon"><Icon size={15} strokeWidth={1.7} /></span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, color: "#dcdcdc", fontWeight: 560 }}>{activity.title}</div>
                    <div className="row-muted" style={{ fontSize: 10.5, color: "#6f6f6f", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{activity.detail}</div>
                  </div>
                  <time style={{ fontSize: 10.5, color: "#5c5c5c", whiteSpace: "nowrap" }}>{relativeTime(activity.createdAt)}</time>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">API keys</h2>
            <p className="panel-sub">Use these keys to integrate with Dumah</p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onManageKeys}>Manage API keys</button>
        </div>
        <div className="panel-body api-keys-grid">
          <div>
            <div style={{ fontSize: 11, color: "#8b8b8b", marginBottom: 6, fontWeight: 560 }}>Public key</div>
            <div className="copy-row">
              <code>{data.settings.publicKey ?? "pk_not_configured"}</code>
              <button className="icon-btn" aria-label="Copy public key" onClick={() => data.settings.publicKey && copy(data.settings.publicKey, "Public key")}>
                <Copy size={13} />
              </button>
            </div>
            <p className="help" style={{ marginTop: 7 }}>Use this key for client-side integrations</p>
          </div>
          <div>
            <div style={{ fontSize: 11, color: "#8b8b8b", marginBottom: 6, fontWeight: 560 }}>Secret keys</div>
            {data.apiKeys.length === 0 ? (
              <div className="help">No secret keys yet.</div>
            ) : (
              data.apiKeys.slice(0, 3).map((key) => (
                <div className="copy-row" key={key.id} style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: 11.5, color: "#d4d4d4" }}>{key.name}</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <code>sk_…{key.key.slice(-4)}</code>
                    <button className="icon-btn" aria-label={`Copy ${key.name} key`} onClick={() => copy(key.key, "Secret key")}>
                      <Copy size={13} />
                    </button>
                  </span>
                </div>
              ))
            )}
            <p className="help" style={{ marginTop: 7 }}>Each secret key is shown once, when it&rsquo;s created</p>
          </div>
        </div>
      </section>
    </>
  );
}
