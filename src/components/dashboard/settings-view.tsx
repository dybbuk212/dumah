"use client";

import {
  Building2,
  Check,
  ChevronDown,
  Copy,
  CreditCard,
  Download,
  Globe,
  KeyRound,
  Layers,
  Mail,
  MoreHorizontal,
  Plus,
  Save,
  Send,
  Server,
  ShieldCheck,
  Trash2,
  Users,
  UserPlus,
  Database,
  X,
  Smartphone,
  Monitor,
} from "lucide-react";
import { useState } from "react";
import type { DashboardData, SettingsTab } from "@/lib/types";
import { apiRequest } from "@/lib/client";
import { Avatar, Modal, StatusPill, classNames, maskKey } from "@/components/ui";

type Notify = (message: string, tone?: "success" | "error") => void;

const tabs: Array<{ id: SettingsTab; label: string; icon: typeof Building2 }> = [
  { id: "general", label: "General", icon: Building2 },
  { id: "team", label: "Team", icon: Users },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "billing", label: "Billing", icon: CreditCard },
  { id: "domains", label: "Domains", icon: Globe },
  { id: "smtp", label: "SMTP", icon: Server },
  { id: "data", label: "Data", icon: Database },
];

const copy = (text: string, label: string, notify: Notify) => {
  void navigator.clipboard.writeText(text);
  notify(`${label} copied.`);
};

export function SettingsView({
  data,
  tab,
  onTabChange,
  notify,
  onRefresh,
  onRequestReset,
  onRequestDelete,
}: {
  data: DashboardData;
  tab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
  notify: Notify;
  onRefresh: () => Promise<void>;
  onRequestReset: () => void;
  onRequestDelete: () => void;
}) {
  const [projectName, setProjectName] = useState(data.settings.workspaceName);
  const [tracking, setTracking] = useState(data.settings.emailTracking ?? "enabled");
  const [language, setLanguage] = useState(data.settings.customerLanguage ?? "English (US)");
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [keyCreateOpen, setKeyCreateOpen] = useState(false);
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"Admin" | "Member" | "Viewer">("Member");
  const [twoFactor, setTwoFactor] = useState(false);
  const [smtpEnabled, setSmtpEnabled] = useState(true);
  const [smtpPasswordVisible, setSmtpPasswordVisible] = useState(false);
  const [testEmail, setTestEmail] = useState("");
  const [newDomain, setNewDomain] = useState("");
  const [retention, setRetention] = useState("keep");

  const usage = 128430;
  const usagePct = Math.round((usage / data.settings.monthlyLimit) * 1000) / 10;

  async function saveGeneral() {
    setSavingGeneral(true);
    try {
      await apiRequest("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({ workspaceName: projectName, emailTracking: tracking, customerLanguage: language }),
      });
      await onRefresh();
      notify("Changes saved.");
    } catch (error) {
      notify((error as Error).message, "error");
    } finally {
      setSavingGeneral(false);
    }
  }

  async function createApiKey(event: React.FormEvent) {
    event.preventDefault();
    try {
      const { key } = await apiRequest<{ key: string }>("/api/api-keys", { method: "POST", body: JSON.stringify({ name: newKeyName }) });
      setFreshKey(key);
      setNewKeyName("");
      setKeyCreateOpen(false);
      await onRefresh();
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  async function revokeKey(id: number) {
    try {
      await apiRequest(`/api/api-keys/${id}`, { method: "DELETE" });
      await onRefresh();
      notify("API key revoked.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  async function rollPublicKey() {
    try {
      await apiRequest("/api/api-keys/roll", { method: "POST" });
      await onRefresh();
      notify("Public key rolled. Old key stops working immediately.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    try {
      await apiRequest("/api/team", { method: "POST", body: JSON.stringify({ email: inviteEmail, role: inviteRole }) });
      await onRefresh();
      setInviteOpen(false);
      setInviteEmail("");
      notify("Invitation sent.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  async function updateRole(id: number, role: string) {
    try {
      await apiRequest(`/api/team/${id}`, { method: "PATCH", body: JSON.stringify({ role }) });
      await onRefresh();
      notify("Role updated.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  async function removeMember(id: number) {
    try {
      await apiRequest(`/api/team/${id}`, { method: "DELETE" });
      await onRefresh();
      notify("Member removed.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  async function addDomain(event: React.FormEvent) {
    event.preventDefault();
    try {
      await apiRequest("/api/domains", { method: "POST", body: JSON.stringify({ domain: newDomain }) });
      await onRefresh();
      setNewDomain("");
      notify("Domain added. Add the DNS records, then verify.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  async function verifyDomain(id: number) {
    try {
      await apiRequest(`/api/domains/${id}`, { method: "PATCH", body: JSON.stringify({ action: "verify" }) });
      await onRefresh();
      notify("Domain verified — you can send now.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  async function deleteDomain(id: number) {
    try {
      await apiRequest(`/api/domains/${id}`, { method: "DELETE" });
      await onRefresh();
      notify("Domain removed.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  function downloadInvoice(month: string, amount: number) {
    const invoice = [`DUMAH — Invoice for ${month}`, ``, `Plan: Scale ($${amount}/mo)`, `Emails included: 250,000`, `Status: Paid`, ``, `Thank you for building with dumah.`].join("\n");
    const url = URL.createObjectURL(new Blob([invoice], { type: "text/plain;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `dumah-invoice-${month.replace(/\s/g, "-").toLowerCase()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportData(kind: "contacts" | "campaigns" | "json") {
    if (kind === "json") {
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "dumah-project-export.json";
      link.click();
      URL.revokeObjectURL(url);
      notify("Project export downloaded.");
      return;
    }
    const rows = kind === "contacts"
      ? [["Email", "First name", "Last name", "Status", "Segment"], ...data.contacts.map((c) => [c.email, c.firstName, c.lastName, c.status, c.segment])]
      : [["Campaign", "Subject", "Status", "Audience", "Recipients"], ...data.campaigns.map((c) => [c.name, c.subject, c.status, c.audience, String(c.recipients)])];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `dumah-${kind}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    notify(`${kind === "contacts" ? "Contacts" : "Campaigns"} exported.`);
  }

  const invoices = [
    { month: "December 2026", amount: 49 },
    { month: "November 2026", amount: 49 },
    { month: "October 2026", amount: 49 },
    { month: "September 2026", amount: 49 },
    { month: "August 2026", amount: 49 },
    { month: "July 2026", amount: 49 },
  ];

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-sub">Settings for this project.</p>
        </div>
      </header>

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} className={classNames(tab === id && "active")} onClick={() => onTabChange(id)} aria-current={tab === id ? "page" : undefined}>
              <Icon size={14} strokeWidth={1.8} />{label}
            </button>
          ))}
        </nav>

        <div className="settings-content">
          {/* ---------- GENERAL ---------- */}
          {tab === "general" && (
            <>
              <section className="panel">
                <div className="panel-header"><div><h2 className="panel-title">Project</h2><p className="panel-sub">The basics your team sees every day.</p></div></div>
                <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 13 }}>
                  <label className="field">Name<input className="input" value={projectName} onChange={(event) => setProjectName(event.target.value)} /></label>
                  <label className="field">Email tracking<select className="select" value={tracking} onChange={(event) => setTracking(event.target.value)}><option value="enabled">Enabled</option><option value="disabled">Disabled</option></select><span className="help">Opens and clicks. Templates and campaigns can override it.</span></label>
                  <label className="field">Customer language<select className="select" value={language} onChange={(event) => setLanguage(event.target.value)}><option>English (US)</option><option>English (UK)</option><option>Français</option><option>Deutsch</option><option>Español</option></select><span className="help">Unsubscribe and preference pages, and email footers.</span></label>
                </div>
                <div className="form-actions">
                  <button className="btn btn-ghost" disabled={savingGeneral} onClick={saveGeneral}><Save size={13} />{savingGeneral ? "Saving…" : "Save changes"}</button>
                </div>
              </section>

              <section className="panel">
                <div className="panel-header">
                  <div><h2 className="panel-title">API keys</h2><p className="panel-sub">Secret keys call the API from your server. Each one is shown once, when it&rsquo;s created.</p></div>
                  <button className="btn btn-ghost btn-sm" onClick={() => setKeyCreateOpen(true)}><Plus size={13} />Create API key</button>
                </div>
                <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {!bannerDismissed && (
                    <div className="info-banner">
                      <KeyRound size={15} />
                      <span>Secret keys are now shown only once. Your existing key keeps working as “Default”. Roll it if you need the value again.</span>
                      <button className="icon-btn" style={{ marginLeft: "auto" }} onClick={() => setBannerDismissed(true)} aria-label="Dismiss"><X size={13} /></button>
                    </div>
                  )}
                  {freshKey && (
                    <div className="info-banner" style={{ borderColor: "rgba(127,178,133,0.4)", background: "var(--green-soft)" }}>
                      <Check size={15} style={{ color: "#8fd49a" }} />
                      <span style={{ minWidth: 0 }}>Copy your new secret key now — you won&rsquo;t see it again.<br /><code className="mono" style={{ fontSize: 10.5, color: "#d9ecd9", wordBreak: "break-all" }}>{freshKey}</code></span>
                      <button className="icon-btn" style={{ marginLeft: "auto" }} onClick={() => copy(freshKey, "Secret key", notify)} aria-label="Copy new key"><Copy size={13} /></button>
                    </div>
                  )}
                  <div className="dtable-wrap" style={{ border: "1px solid var(--border)", borderRadius: 9 }}>
                    <table className="dtable">
                      <thead><tr><th>Key</th><th>Access</th><th>Last used</th><th>Expires</th><th style={{ width: 70 }} /></tr></thead>
                      <tbody>
                        {data.apiKeys.map((key) => (
                          <tr key={key.id}>
                            <td><strong>{key.name}</strong><br /><code className="mono" style={{ fontSize: 10, color: "#8b8b8b" }}>sk_…{key.key.slice(-4)}</code></td>
                            <td>{key.access}<br /><span className="row-muted">{key.scope}</span></td>
                            <td className="row-muted">{key.lastUsedAt ? "Recently" : "Never"}</td>
                            <td className="row-muted">{key.expiresAt ? "Scheduled" : "Never"}</td>
                            <td>
                              <span style={{ display: "flex", gap: 2, justifyContent: "flex-end" }}>
                                <button className="icon-btn" aria-label="Copy key" onClick={() => copy(key.key, "Secret key", notify)}><Copy size={13} /></button>
                                <button className="icon-btn" aria-label="Revoke key" onClick={() => revokeKey(key.id)}><Trash2 size={13} /></button>
                              </span>
                            </td>
                          </tr>
                        ))}
                        {data.apiKeys.length === 0 && <tr><td colSpan={5} className="row-muted" style={{ textAlign: "center", padding: 18 }}>No secret keys yet.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: "#8b8b8b", fontWeight: 560, marginBottom: 6 }}>Public key</div>
                    <div className="copy-row">
                      <code>{data.settings.publicKey ? maskKey(data.settings.publicKey, 12, 6) : "pk_not_configured"}</code>
                      <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <button className="icon-btn" aria-label="Copy public key" onClick={() => data.settings.publicKey && copy(data.settings.publicKey, "Public key", notify)}><Copy size={13} /></button>
                        <button className="btn btn-ghost btn-xs" onClick={rollPublicKey}><Send size={11} />Roll</button>
                      </span>
                    </div>
                    <p className="help" style={{ marginTop: 7 }}>Only tracks events, so it&rsquo;s safe to use in browser and app code.</p>
                  </div>
                </div>
              </section>

              <section className="panel" style={{ borderColor: "rgba(229,72,77,0.3)" }}>
                <div className="panel-header"><div><h2 className="panel-title" style={{ color: "#ffb4b4" }}>Danger zone</h2></div></div>
                <div className="panel-body" style={{ display: "flex", flexDirection: "column" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, padding: "6px 0 14px", borderBottom: "1px solid var(--border)" }}>
                    <div><strong style={{ fontSize: 12, color: "#e8e8e8" }}>Reset project data</strong><p className="help" style={{ marginTop: 3 }}>Deletes campaigns, contacts, workflows, templates and events. API keys, domains and billing stay.</p></div>
                    <button className="btn btn-danger btn-sm" onClick={onRequestReset}>Reset data</button>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, paddingTop: 14 }}>
                    <div><strong style={{ fontSize: 12, color: "#e8e8e8" }}>Delete project</strong><p className="help" style={{ marginTop: 3 }}>Permanently deletes this project and everything in it. This can&rsquo;t be undone.</p></div>
                    <button className="btn btn-danger btn-sm" style={{ borderColor: "rgba(229,72,77,0.65)", background: "rgba(229,72,77,0.12)" }} onClick={onRequestDelete}>Delete project</button>
                  </div>
                </div>
              </section>
            </>
          )}

          {/* ---------- TEAM ---------- */}
          {tab === "team" && (
            <section className="panel">
              <div className="panel-header">
                <div><h2 className="panel-title">Team</h2><p className="panel-sub">Who has access to this project, and what they can do.</p></div>
                <button className="btn btn-primary btn-sm" onClick={() => setInviteOpen(true)}><UserPlus size={13} />Invite member</button>
              </div>
              <div className="dtable-wrap">
                <table className="dtable">
                  <thead><tr><th>Member</th><th>Role</th><th>Status</th><th style={{ width: 44 }} /></tr></thead>
                  <tbody>
                    {data.teamMembers.map((member) => {
                      const isOwner = member.role === "Owner";
                      return (
                        <tr key={member.id}>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              <Avatar name={member.name} size="sm" />
                              <span><strong>{member.name}</strong><span className="row-muted" style={{ display: "block" }}>{member.email}</span></span>
                            </div>
                          </td>
                          <td>
                            {isOwner ? (
                              <span className="pill">Owner</span>
                            ) : (
                              <label className="search-input" style={{ cursor: "pointer", width: 130 }}>
                                <select value={member.role} onChange={(event) => updateRole(member.id, event.target.value)} style={{ background: "transparent", border: "none", outline: "none", fontSize: 12, color: "#c9c9c9", width: "100%" }} aria-label={`Role for ${member.name}`}>
                                  {["Admin", "Member", "Viewer"].map((role) => <option key={role} value={role} style={{ background: "#1b1b1b" }}>{role}</option>)}
                                </select>
                                <ChevronDown size={12} />
                              </label>
                            )}
                          </td>
                          <td><StatusPill status={member.status} /></td>
                          <td style={{ textAlign: "right" }}>
                            {!isOwner && <button className="icon-btn" aria-label={`Remove ${member.name}`} onClick={() => removeMember(member.id)}><Trash2 size={14} /></button>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* ---------- SECURITY ---------- */}
          {tab === "security" && (
            <>
              <section className="panel">
                <div className="panel-body" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span className="stat-icon" style={{ width: 34, height: 34, borderRadius: 9 }}><ShieldCheck size={16} /></span>
                    <div><strong style={{ fontSize: 12.5, color: "#e8e8e8" }}>Two-factor authentication</strong><p className="help" style={{ marginTop: 2 }}>Require a verification code from your authenticator app when signing in.</p></div>
                  </div>
                  <button className={classNames("switch", twoFactor && "on")} role="switch" aria-checked={twoFactor} aria-label="Toggle two-factor authentication" onClick={() => { setTwoFactor(!twoFactor); notify(twoFactor ? "Two-factor authentication disabled." : "Two-factor authentication enabled."); }}>
                    <span className="switch-knob" />
                  </button>
                </div>
              </section>

              <section className="panel">
                <div className="panel-header"><div><h2 className="panel-title">Active sessions</h2><p className="panel-sub">Devices currently signed in to this project.</p></div>
                  <button className="btn btn-danger btn-sm" onClick={() => notify("All other sessions have been signed out.")}>Sign out others</button>
                </div>
                <div>
                  {[
                    { device: "MacBook Pro · Chrome", meta: "New York · this device · active now", icon: Monitor, current: true },
                    { device: "iPhone 15 · Dumah mobile", meta: "New York · last active 3 days ago", icon: Smartphone, current: false },
                    { device: "Windows PC · Chrome", meta: "Brooklyn · last active 2 weeks ago", icon: Monitor, current: false },
                  ].map((session) => (
                    <div key={session.device} className="activity-item">
                      <span className="activity-icon"><session.icon size={15} /></span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, color: "#dcdcdc", fontWeight: 560 }}>{session.device}</div>
                        <div style={{ fontSize: 10.5, color: "#6f6f6f", marginTop: 2 }}>{session.meta}</div>
                      </div>
                      {session.current ? <span className="pill pill-active"><span className="dot" />Current</span> : <button className="btn btn-ghost btn-xs" onClick={() => notify("Session revoked.")}>Revoke</button>}
                    </div>
                  ))}
                </div>
              </section>

              <section className="panel">
                <div className="panel-header"><div><h2 className="panel-title">Password</h2><p className="panel-sub">Update the password for your account.</p></div></div>
                <form className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 13 }} onSubmit={(event) => { event.preventDefault(); notify("Password updated."); event.currentTarget.reset(); }}>
                  <label className="field">Current password<input required type="password" className="input" autoComplete="current-password" placeholder="••••••••••" /></label>
                  <label className="field">New password<input required type="password" minLength={10} className="input" autoComplete="new-password" placeholder="At least 10 characters" /></label>
                  <div className="form-actions" style={{ padding: 0, borderTop: "none", justifyContent: "flex-start" }}><button type="submit" className="btn btn-primary btn-sm">Update password</button></div>
                </form>
              </section>
            </>
          )}

          {/* ---------- BILLING ---------- */}
          {tab === "billing" && (
            <>
              <section className="panel">
                <div className="panel-header">
                  <div><h2 className="panel-title">Scale plan</h2><p className="panel-sub">$49 per month · up to {data.settings.monthlyLimit.toLocaleString()} emails · no contact limits</p></div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="pill pill-active"><span className="dot" />Current plan</span>
                    <button className="btn btn-ghost btn-sm" onClick={() => notify("You’re on the Scale plan. Contact sales for Enterprise.")}>Manage plan</button>
                  </div>
                </div>
                <div className="panel-body">
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#8b8b8b", marginBottom: 7 }}>
                    <span>{usage.toLocaleString()} of {data.settings.monthlyLimit.toLocaleString()} emails used</span><strong style={{ color: "#e5e5e5" }}>{usagePct}%</strong>
                  </div>
                  <div className="usage-bar"><i style={{ width: `${usagePct}%` }} /></div>
                  <p className="help" style={{ marginTop: 8 }}>Your allowance resets on July 1, 2026. Need more room? <button className="text-link" onClick={() => notify("Our team will reach out within one business day.")}>Talk to us</button></p>
                </div>
              </section>

              <section className="panel">
                <div className="panel-header"><div><h2 className="panel-title">Payment method</h2><p className="panel-sub">The card we charge on the 1st of each month.</p></div>
                  <button className="btn btn-ghost btn-sm" onClick={() => notify("Update your card from the Stripe billing portal — link emailed to alex@dumah.email.")}>Update</button>
                </div>
                <div className="panel-body" style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <span className="stat-icon" style={{ width: 44, height: 32, borderRadius: 6, fontSize: 9, fontWeight: 800, letterSpacing: 1 }}>VISA</span>
                  <div><strong style={{ fontSize: 12, color: "#e5e5e5" }}>Visa ending in 4242</strong><p className="help" style={{ marginTop: 2 }}>Expires 08 / 27 · alex@dumah.email</p></div>
                </div>
              </section>

              <section className="panel">
                <div className="panel-header"><div><h2 className="panel-title">Billing history</h2><p className="panel-sub">Receipts for the last six months.</p></div></div>
                <div className="dtable-wrap">
                  <table className="dtable">
                    <thead><tr><th>Invoice</th><th>Date</th><th>Amount</th><th>Status</th><th style={{ width: 48 }} /></tr></thead>
                    <tbody>
                      {invoices.map((invoice) => (
                        <tr key={invoice.month}>
                          <td><strong>{invoice.month}</strong></td>
                          <td className="row-muted">{invoice.month.split(" ")[0]} 1</td>
                          <td>${invoice.amount}.00</td>
                          <td><StatusPill status="paid" /></td>
                          <td style={{ textAlign: "right" }}><button className="icon-btn" aria-label={`Download invoice for ${invoice.month}`} onClick={() => downloadInvoice(invoice.month, invoice.amount)}><Download size={14} /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {/* ---------- DOMAINS ---------- */}
          {tab === "domains" && (
            <>
              <form className="panel" onSubmit={addDomain}>
                <div className="panel-body" style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
                  <label className="field" style={{ flex: 1, minWidth: 240 }}>Add a domain<input className="input" value={newDomain} onChange={(event) => setNewDomain(event.target.value)} placeholder="mail.example.com" autoComplete="off" /><span className="help">We&rsquo;ll generate the DNS records you need for SPF, DKIM and DMARC.</span></label>
                  <button type="submit" className="btn btn-primary" disabled={!newDomain.trim()}><Plus size={14} />Add domain</button>
                </div>
              </form>

              {data.domains.length === 0 && (
                <div className="panel empty"><div className="empty-icon"><Globe size={19} strokeWidth={1.6} /></div><h3>No domains yet</h3><p>Add a domain and we&rsquo;ll verify it so you can send from your own address.</p></div>
              )}

              {data.domains.map((domain) => (
                <section key={domain.id} className="panel">
                  <div className="panel-header">
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <span className="stat-icon" style={{ width: 34, height: 34, borderRadius: 9 }}><Globe size={16} /></span>
                      <div>
                        <h2 className="panel-title">{domain.domain}</h2>
                        <p className="panel-sub">{domain.status === "verified" ? "Verified and ready to send" : "Awaiting DNS propagation — add these records at your DNS provider"}</p>
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <StatusPill status={domain.status} />
                      {domain.status === "pending" && <button className="btn btn-primary btn-sm" onClick={() => verifyDomain(domain.id)}><Check size={13} />Verify now</button>}
                      <button className="icon-btn" aria-label={`Delete ${domain.domain}`} onClick={() => deleteDomain(domain.id)}><Trash2 size={14} /></button>
                    </div>
                  </div>
                  <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {[
                      { type: "MX", name: `mail.${domain.domain}`, value: "route.dumah.email · priority 10" },
                      { type: "TXT", name: domain.domain, value: "v=spf1 include:dumah.email ~all" },
                      { type: "TXT", name: `dumah._domainkey.${domain.domain}`, value: "v=DKIM1; k=rsa; p=MIGfMA0GCSq…" },
                      { type: "TXT", name: `_dmarc.${domain.domain}`, value: "v=DMARC1; p=quarantine; rua=mailto:dmarc@dumah.email" },
                    ].map((record) => (
                      <div key={record.type + record.name} className="dns-row">
                        <span className="pill" style={{ minWidth: 38, justifyContent: "center" }}>{record.type}</span>
                        <div style={{ minWidth: 0, flex: 1 }}><code>{record.name}</code><br /><code style={{ color: "#7f7f7f" }}>{record.value}</code></div>
                        <button className="icon-btn" aria-label="Copy record" onClick={() => copy(`${record.type} ${record.name} ${record.value}`, "DNS record", notify)}><Copy size={13} /></button>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </>
          )}

          {/* ---------- SMTP ---------- */}
          {tab === "smtp" && (
            <>
              <section className="panel">
                <div className="panel-body" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span className="stat-icon" style={{ width: 34, height: 34, borderRadius: 9 }}><Server size={16} /></span>
                    <div><strong style={{ fontSize: 12.5, color: "#e8e8e8" }}>SMTP relay</strong><p className="help" style={{ marginTop: 2 }}>Send from any tool, framework or legacy app that speaks SMTP.</p></div>
                  </div>
                  <button className={classNames("switch", smtpEnabled && "on")} role="switch" aria-checked={smtpEnabled} aria-label="Toggle SMTP relay" onClick={() => { setSmtpEnabled(!smtpEnabled); notify(smtpEnabled ? "SMTP relay disabled." : "SMTP relay enabled."); }}>
                    <span className="switch-knob" />
                  </button>
                </div>
              </section>

              <section className="panel">
                <div className="panel-header"><div><h2 className="panel-title">Connection details</h2><p className="panel-sub">Point your mail client here. STARTTLS on port 587, or SMTPS on 465.</p></div>
                  <button className="text-link" onClick={() => notify("SMTP password rotated. Update your servers with the new one.")}>Generate new password</button>
                </div>
                <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {[
                    { label: "Host", value: "smtp.dumah.email" },
                    { label: "Port", value: "587 · STARTTLS (or 465 · SMTPS)" },
                    { label: "Username", value: "smtp@dumah.email" },
                  ].map((row) => (
                    <div key={row.label} className="copy-row">
                      <span style={{ fontSize: 10.5, color: "#8b8b8b", width: 76, flexShrink: 0 }}>{row.label}</span>
                      <code style={{ flex: 1 }}>{row.value}</code>
                      <button className="icon-btn" aria-label={`Copy ${row.label}`} onClick={() => copy(row.value, row.label, notify)}><Copy size={13} /></button>
                    </div>
                  ))}
                  <div className="copy-row">
                    <span style={{ fontSize: 10.5, color: "#8b8b8b", width: 76, flexShrink: 0 }}>Password</span>
                    <code style={{ flex: 1 }}>{smtpPasswordVisible ? "smtp_9f2e4c7a1b8d6e5f0a3c" : "••••••••••••••••••••••••"}</code>
                    <button className="icon-btn" aria-label={smtpPasswordVisible ? "Hide password" : "Show password"} onClick={() => setSmtpPasswordVisible(!smtpPasswordVisible)}><KeyRound size={13} /></button>
                    <button className="icon-btn" aria-label="Copy password" onClick={() => copy("smtp_9f2e4c7a1b8d6e5f0a3c", "SMTP password", notify)}><Copy size={13} /></button>
                  </div>
                </div>
              </section>

              <section className="panel">
                <div className="panel-header"><div><h2 className="panel-title">Send a test email</h2><p className="panel-sub">We&rsquo;ll deliver it through the relay in a few seconds.</p></div></div>
                <form className="panel-body" style={{ display: "flex", gap: 10, flexWrap: "wrap" }} onSubmit={(event) => { event.preventDefault(); if (!testEmail.trim()) return; notify(`Test email sent to ${testEmail.trim()}.`); setTestEmail(""); }}>
                  <input className="input" type="email" required value={testEmail} onChange={(event) => setTestEmail(event.target.value)} placeholder="you@example.com" style={{ flex: 1, minWidth: 220 }} aria-label="Test recipient" />
                  <button type="submit" className="btn btn-primary"><Send size={13} />Send test</button>
                </form>
              </section>
            </>
          )}

          {/* ---------- DATA ---------- */}
          {tab === "data" && (
            <>
              <section className="panel">
                <div className="panel-header"><div><h2 className="panel-title">Export your data</h2><p className="panel-sub">Everything in this project, in open formats. Take it with you any time.</p></div></div>
                <div className="panel-body" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                  {[
                    { label: "Contacts", sub: "CSV · email, name, status, segment", action: () => exportData("contacts"), icon: Users },
                    { label: "Campaigns", sub: "CSV · name, subject, status, audience", action: () => exportData("campaigns"), icon: Mail },
                    { label: "All project data", sub: "JSON · campaigns, contacts, workflows, segments, metrics", action: () => exportData("json"), icon: Database },
                  ].map((item) => (
                    <button key={item.label} className="radio-card" style={{ alignItems: "center" }} onClick={item.action}>
                      <span className="flow-node-icon"><item.icon size={15} /></span>
                      <span style={{ minWidth: 0 }}>
                        <strong>{item.label}</strong>
                        <span>{item.sub}</span>
                      </span>
                      <Download size={14} style={{ marginLeft: "auto", color: "#8b8b8b" }} />
                    </button>
                  ))}
                </div>
              </section>

              <section className="panel">
                <div className="panel-header"><div><h2 className="panel-title">Data retention</h2><p className="panel-sub">How long raw event logs (opens, clicks, bounces) are kept.</p></div></div>
                <div className="panel-body" style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
                  <label className="field" style={{ flex: 1, minWidth: 220 }}>Keep event data<select className="select" value={retention} onChange={(event) => setRetention(event.target.value)}><option value="keep">Forever (default)</option><option value="1y">1 year</option><option value="90d">90 days</option></select></label>
                  <button className="btn btn-ghost" onClick={() => notify("Data retention updated.")}><Save size={13} />Save</button>
                </div>
              </section>

              <section className="panel" style={{ borderColor: "rgba(229,72,77,0.3)" }}>
                <div className="panel-header"><div><h2 className="panel-title" style={{ color: "#ffb4b4" }}>Danger zone</h2><p className="panel-sub">Deletion affects campaigns, contacts, workflows, templates and events.</p></div></div>
                <div className="panel-body" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => exportData("json")}><Download size={13} />Export everything first</button>
                  <button className="btn btn-danger btn-sm" onClick={onRequestReset}>Reset project data</button>
                  <button className="btn btn-danger btn-sm" style={{ borderColor: "rgba(229,72,77,0.65)", background: "rgba(229,72,77,0.12)" }} onClick={onRequestDelete}>Delete project</button>
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      <Modal open={keyCreateOpen} onClose={() => setKeyCreateOpen(false)} title="Create API key" description="Give the key a name you’ll recognize later, e.g. “Production server”.">
        <form onSubmit={createApiKey}>
          <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label className="field">Key name *<input autoFocus required className="input" value={newKeyName} onChange={(event) => setNewKeyName(event.target.value)} placeholder="e.g., Production server" /></label>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setKeyCreateOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary"><KeyRound size={13} />Create key</button>
          </div>
        </form>
      </Modal>

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite a member" description="They’ll get an email with a link to join this project.">
        <form onSubmit={invite}>
          <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label className="field">Email address *<input autoFocus required type="email" className="input" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="teammate@example.com" /></label>
            <label className="field">Role<select className="select" value={inviteRole} onChange={(event) => setInviteRole(event.target.value as typeof inviteRole)}><option value="Admin">Admin — everything except deleting the project</option><option value="Member">Member — create and send, no settings</option><option value="Viewer">Viewer — read-only access</option></select></label>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setInviteOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary"><UserPlus size={13} />Send invitation</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
