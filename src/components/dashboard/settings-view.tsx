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
  Mail,
  Plus,
  Save,
  Send,
  Server,
  ShieldCheck,
  Trash2,
  Users,
  UserPlus,
  Database,
} from "lucide-react";
import { useState } from "react";
import type { DashboardData, SettingsTab } from "@/lib/types";
import { apiRequest } from "@/lib/client";
import { Avatar, Modal, StatusPill, classNames, maskKey } from "@/components/ui";
import type { DnsRecord, DnssecGuidance } from "@/lib/types";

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
  const [newKeyName, setNewKeyName] = useState("");
  const [keyCreateOpen, setKeyCreateOpen] = useState(false);
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"Admin" | "Member" | "Viewer">("Member");
  const [newDomain, setNewDomain] = useState("");
  const [dnssecById, setDnssecById] = useState<Record<number, DnssecGuidance>>({});
  const [relayOpen, setRelayOpen] = useState(false);
  const [relayName, setRelayName] = useState("");
  const [relayProvider, setRelayProvider] = useState<"ses" | "postmark" | "resend" | "powermta">("ses");
  const [relayTransport, setRelayTransport] = useState<"http" | "smtp-bridge">("http");
  const [relayEndpoint, setRelayEndpoint] = useState("");
  const [relayRegion, setRelayRegion] = useState("");
  const [relayPool, setRelayPool] = useState("");
  const [relaySecret, setRelaySecret] = useState("");
  const [relaySecret2, setRelaySecret2] = useState("");
  const [relayRate, setRelayRate] = useState("");
  const [retention, setRetention] = useState("keep");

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
      notify("Public key rolled.");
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
      notify("Added. No invitation email is sent yet.");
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
      const created = (await apiRequest("/api/domains", { method: "POST", body: JSON.stringify({ domain: newDomain }) })) as { id: number; detail?: string; dnssec?: DnssecGuidance };
      await onRefresh();
      setNewDomain("");
      const guidance = created.dnssec;
      if (guidance) setDnssecById((current) => ({ ...current, [created.id]: guidance }));
      notify(created.detail ?? "Domain added.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  const [verifyingDomain, setVerifyingDomain] = useState<number | null>(null);

  async function verifyDomain(id: number) {
    setVerifyingDomain(id);
    try {
      const result = (await apiRequest(`/api/domains/${id}/verify`, { method: "POST" })) as { status: string; detail?: string; dnssec?: DnssecGuidance };
      await onRefresh();
      const next = result.dnssec;
      if (next) setDnssecById((current) => ({ ...current, [id]: next }));
      notify(result.detail ?? (result.status === "verified" ? "Domain verified." : "Still waiting for DNS."), result.status === "verified" ? "success" : "error");
    } catch (error) {
      notify((error as Error).message, "error");
    } finally {
      setVerifyingDomain(null);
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

  async function createRelay(event: React.FormEvent) {
    event.preventDefault();
    try {
      await apiRequest("/api/relays", {
        method: "POST",
        body: JSON.stringify({
          name: relayName,
          provider: relayProvider,
          transport: relayTransport,
          endpoint: relayEndpoint,
          region: relayRegion || null,
          poolName: relayPool || null,
          authSecretRef: relaySecret,
          secretRef: relaySecret2 || null,
          maxMessagesPerSecond: Number(relayRate) || 0,
          enabled: true,
        }),
      });
      await onRefresh();
      setRelayOpen(false);
      setRelayName("");
      setRelayEndpoint("");
      setRelayRegion("");
      setRelayPool("");
      setRelaySecret("");
      setRelaySecret2("");
      setRelayRate("");
      notify("Relay added. Set its secrets in the Worker environment.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  async function setRelayEnabled(id: number, enabled: boolean) {
    try {
      await apiRequest(`/api/relays/${id}`, { method: "PATCH", body: JSON.stringify({ enabled }) });
      await onRefresh();
      notify(enabled ? "Relay enabled." : "Relay disabled.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  async function deleteRelay(id: number) {
    try {
      await apiRequest(`/api/relays/${id}`, { method: "DELETE" });
      await onRefresh();
      notify("Relay deleted.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  const recordLabel = (record: DnsRecord) =>
    record.purpose === "SPF" ? "SPF" : record.purpose === "DKIM" ? "DKIM" : record.purpose === "DMARC" ? "DMARC" : record.purpose === "RETURN_PATH" ? "Return path" : "Other";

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
                  <div><h2 className="panel-title">API keys</h2><p className="panel-sub">The API doesn&rsquo;t accept keys yet; the admin login protects it. Secrets are shown once.</p></div>
                  <button className="btn btn-ghost btn-sm" onClick={() => setKeyCreateOpen(true)}><Plus size={13} />Create API key</button>
                </div>
                <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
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
                    <p className="help" style={{ marginTop: 7 }}>Event tracking with this key isn&rsquo;t implemented yet.</p>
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
                <div><h2 className="panel-title">Team</h2><p className="panel-sub">A record of your team. Roles aren&rsquo;t enforced; sign-in uses the admin password.</p></div>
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
            <section className="panel">
              <div className="panel-header"><div><h2 className="panel-title">Security</h2><p className="panel-sub">One admin password protects this install. Sessions last 7 days.</p></div></div>
              <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <p className="help">To change the password, update DUMAH_ADMIN_PASSWORD on the server. Changing it signs everyone out.</p>
                <p className="help">Two-factor authentication and per-device sessions aren&rsquo;t available yet. Cloudflare Access can add both in front of the app.</p>
              </div>
            </section>
          )}

          {/* ---------- BILLING ---------- */}
          {tab === "billing" && (
            <section className="panel">
              <div className="panel-header"><div><h2 className="panel-title">Billing</h2><p className="panel-sub">Self-hosted: no plan, payment method or invoices are connected.</p></div></div>
              <div className="panel-body"><p className="help">You pay Cloudflare and your email provider directly.</p></div>
            </section>
          )}

          {/* ---------- DOMAINS ---------- */}
          {tab === "domains" && (
            <>
              <form className="panel" onSubmit={addDomain}>
                <div className="panel-body" style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
                  <label className="field" style={{ flex: 1, minWidth: 240 }}>Add a domain<input className="input" value={newDomain} onChange={(event) => setNewDomain(event.target.value)} placeholder="mail.example.com" autoComplete="off" /><span className="help">Needs a relay first (Settings → SMTP) so Dumah knows which provider to verify with.</span></label>
                  <button type="submit" className="btn btn-primary" disabled={!newDomain.trim()}><Plus size={14} />Add domain</button>
                </div>
              </form>

              {data.domains.length === 0 && (
                <div className="panel empty"><div className="empty-icon"><Globe size={19} strokeWidth={1.6} /></div><h3>No domains yet</h3><p>Dumah asks your provider for the DNS records, then you add them at your DNS host.</p></div>
              )}

              {data.domains.map((domain) => (
                <section key={domain.id} className="panel">
                  <div className="panel-header">
                    <div>
                      <h2 className="panel-title">{domain.domain}</h2>
                      <p className="panel-sub">
                        {domain.status === "verified"
                          ? `Verified${domain.lastVerifiedAt ? ` ${new Date(domain.lastVerifiedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}. You can send from this domain.`
                          : domain.dnsRecords.length > 0
                            ? "Add these records at your DNS provider, then press Verify. DNS changes can take a few hours."
                            : "Press Verify to get the DNS records for this domain."}
                      </p>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <StatusPill status={domain.status} />
                      <button className="btn btn-primary btn-sm" disabled={verifyingDomain === domain.id} onClick={() => verifyDomain(domain.id)}><Check size={13} />{verifyingDomain === domain.id ? "Checking…" : domain.status === "verified" ? "Re-check" : "Verify"}</button>
                      <button className="icon-btn" aria-label={`Delete ${domain.domain}`} onClick={() => deleteDomain(domain.id)}><Trash2 size={14} /></button>
                    </div>
                  </div>
                  {domain.dnsRecords.length > 0 && (
                    <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {domain.dnsRecords.map((record) => (
                        <div key={`${record.type}-${record.name}`} className="dns-row">
                          <span className="pill" style={{ minWidth: 52, justifyContent: "center" }}>{record.type}</span>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <code>{record.name}</code>
                            <br />
                            <code style={{ color: "#7f7f7f", wordBreak: "break-all" }}>{record.value}</code>
                          </div>
                          <span className={classNames("pill", record.status === "verified" ? "pill-verified" : record.status === "failed" ? "pill-failed" : "pill-pending")}>
                            {record.purpose === "DMARC" ? "DMARC" : record.purpose === "SPF" ? "SPF" : record.purpose === "DKIM" ? "DKIM" : record.purpose === "RETURN_PATH" ? "Return path" : "Other"}
                            {record.optional ? " · optional" : ""}
                          </span>
                          <button className="icon-btn" aria-label="Copy record value" onClick={() => copy(record.value, "DNS record", notify)}><Copy size={13} /></button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </>
          )}

          {/* ---------- SMTP ---------- */}
          {tab === "smtp" && (
            <>
              <section className="panel">
                <div className="panel-header">
                  <div><h2 className="panel-title">Relays</h2><p className="panel-sub">How email leaves this project. Credentials live in the Worker environment, never in the database.</p></div>
                  <button className="btn btn-primary btn-sm" onClick={() => setRelayOpen(true)}><Plus size={13} />Add relay</button>
                </div>
                {data.relays.length === 0 ? (
                  <div className="empty">
                    <div className="empty-icon"><Server size={19} strokeWidth={1.6} /></div>
                    <h3>No relays configured</h3>
                    <p>Add a provider (SES, Postmark, Resend) or an HTTPS bridge to a VPS that can reach port 25. Sending is impossible until one exists.</p>
                    <div className="empty-actions"><button className="btn btn-primary btn-sm" onClick={() => setRelayOpen(true)}><Plus size={13} />Add relay</button></div>
                  </div>
                ) : (
                  <div className="dtable-wrap">
                    <table className="dtable">
                      <thead><tr><th>Relay</th><th>Provider</th><th>Credential</th><th>Status</th><th style={{ width: 110 }} /></tr></thead>
                      <tbody>
                        {data.relays.map((relay) => (
                          <tr key={relay.id}>
                            <td><strong>{relay.name}</strong><span className="row-muted" style={{ display: "block" }}>{relay.transport}{relay.region ? ` · ${relay.region}` : ""}{relay.poolName ? ` · ${relay.poolName}` : ""}</span></td>
                            <td>{relay.provider}</td>
                            <td><code className="mono" style={{ fontSize: 10, color: "#8b8b8b" }}>{relay.authSecretRef}</code></td>
                            <td><StatusPill status={relay.enabled ? "active" : "paused"} /></td>
                            <td style={{ textAlign: "right" }}>
                              <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
                                <button className="btn btn-ghost btn-xs" onClick={() => setRelayEnabled(relay.id, !relay.enabled)}>{relay.enabled ? "Disable" : "Enable"}</button>
                                <button className="icon-btn" aria-label={`Delete ${relay.name}`} onClick={() => deleteRelay(relay.id)}><Trash2 size={14} /></button>
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="panel">
                <div className="panel-header"><div><h2 className="panel-title">Routing</h2><p className="panel-sub">Which relay handles which recipients. Rules are edited in the database for now.</p></div></div>
                <div className="panel-body">
                  {data.settings.routing.length === 0 ? (
                    <p className="help">No routing rules — every recipient uses the first enabled relay.</p>
                  ) : (
                    data.settings.routing.map((rule, index) => (
                      <div key={index} className="dns-row" style={{ marginBottom: 8 }}>
                        <code>{rule.recipientDomains.join(", ")}</code>
                        <span style={{ marginLeft: "auto" }} className="pill">{rule.provider}</span>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="panel">
                <div className="panel-header"><div><h2 className="panel-title">Suppressions</h2><p className="panel-sub">Addresses that will never be emailed again.</p></div></div>
                <div className="panel-body" style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
                  <div><div style={{ fontSize: 9, color: "#6f6f6f", textTransform: "uppercase", letterSpacing: 0.6 }}>Hard bounces</div><div style={{ fontSize: 18, fontWeight: 650 }}>{data.suppressionCounts.hardBounce}</div></div>
                  <div><div style={{ fontSize: 9, color: "#6f6f6f", textTransform: "uppercase", letterSpacing: 0.6 }}>Complaints</div><div style={{ fontSize: 18, fontWeight: 650 }}>{data.suppressionCounts.complaint}</div></div>
                  <div><div style={{ fontSize: 9, color: "#6f6f6f", textTransform: "uppercase", letterSpacing: 0.6 }}>Flagged invalid</div><div style={{ fontSize: 18, fontWeight: 650 }}>{data.suppressionCounts.sharmotaInvalid}</div></div>
                </div>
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
                <div className="panel-header"><div><h2 className="panel-title">Data retention</h2><p className="panel-sub">Automatic cleanup isn&rsquo;t available yet. Data stays until you delete it.</p></div></div>
                <div className="panel-body" style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
                  <label className="field" style={{ flex: 1, minWidth: 220 }}>Keep event data<select disabled className="select" value={retention} onChange={(event) => setRetention(event.target.value)}><option value="keep">Forever (default)</option><option value="1y">1 year</option><option value="90d">90 days</option></select></label>
                  <button className="btn btn-ghost" disabled><Save size={13} />Save</button>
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

      <Modal open={relayOpen} onClose={() => setRelayOpen(false)} title="Add relay" description="The credential itself is stored as a Worker secret, never in the database.">
        <form onSubmit={createRelay}>
          <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="field-row">
              <label className="field">Name *<input autoFocus required className="input" value={relayName} onChange={(event) => setRelayName(event.target.value)} placeholder="e.g., SES production" /></label>
              <label className="field">Provider<select className="select" value={relayProvider} onChange={(event) => setRelayProvider(event.target.value as typeof relayProvider)}><option value="ses">Amazon SES</option><option value="postmark">Postmark</option><option value="resend">Resend</option><option value="powermta">PowerMTA (via bridge)</option></select></label>
            </div>
            <div className="field-row">
              <label className="field">Transport<select className="select" value={relayTransport} onChange={(event) => setRelayTransport(event.target.value as typeof relayTransport)}><option value="http">HTTPS API</option><option value="smtp-bridge">SMTP bridge (VPS)</option></select></label>
              <label className="field">Endpoint<input className="input" value={relayEndpoint} onChange={(event) => setRelayEndpoint(event.target.value)} placeholder={relayTransport === "smtp-bridge" ? "https://bridge.example.com/send" : "https://api.postmarkapp.com/email"} /></label>
            </div>
            <div className="field-row">
              <label className="field">Region<input className="input" value={relayRegion} onChange={(event) => setRelayRegion(event.target.value)} placeholder="us-east-1 (SES only)" /></label>
              <label className="field">Pool / stream<input className="input" value={relayPool} onChange={(event) => setRelayPool(event.target.value)} placeholder="Configuration set or message stream" /></label>
            </div>
            <div className="field-row">
              <label className="field">Credential secret name *<input required className="input" value={relaySecret} onChange={(event) => setRelaySecret(event.target.value)} placeholder="SES_ACCESS_KEY_ID" /><span className="help">The name of the secret that holds the key.</span></label>
              <label className="field">Second secret name<input className="input" value={relaySecret2} onChange={(event) => setRelaySecret2(event.target.value)} placeholder="SES_SECRET_ACCESS_KEY" /></label>
            </div>
            <label className="field">Max messages per second<input className="input" type="number" min={0} value={relayRate} onChange={(event) => setRelayRate(event.target.value)} placeholder="0 = unlimited" /></label>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setRelayOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary"><Plus size={13} />Add relay</button>
          </div>
        </form>
      </Modal>

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite a member" description="Adds them to the list. Invitation emails aren’t available yet.">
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
