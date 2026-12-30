"use client";

import {
  ArrowLeft,
  Bold,
  Check,
  ChevronDown,
  Italic,
  Link2,
  List,
  ListOrdered,
  Mail,
  Megaphone,
  Minus,
  Code,
  Underline,
  Strikethrough,
  AlignLeft,
  Image as ImageIcon,
  Type,
  Send,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import type { Campaign, DashboardData, Template } from "@/lib/types";
import { apiRequest } from "@/lib/client";
import { classNames } from "@/components/ui";

type Notify = (message: string, tone?: "success" | "error") => void;

const campaignTypes = [
  { id: "marketing", name: "Marketing", description: "Subscribed contacts, includes unsubscribe link" },
  { id: "transactional", name: "Transactional", description: "All contacts, no subscription check or footer" },
  { id: "headless", name: "Headless", description: "Subscribed contacts, no Dumah footer" },
] as const;

const toolbarIcons = [Bold, Italic, Underline, Strikethrough, Code, List, ListOrdered, AlignLeft, Link2, ImageIcon] as const;

export function CampaignCreateView({
  data,
  template,
  editCampaign,
  notify,
  onBack,
  onSaved,
  onGoDomains,
}: {
  data: DashboardData;
  template?: Template | null;
  editCampaign?: Campaign | null;
  notify: Notify;
  onBack: () => void;
  onSaved: () => Promise<void>;
  onGoDomains: () => void;
}) {
  const [name, setName] = useState(editCampaign?.name ?? template?.name ?? "");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<(typeof campaignTypes)[number]["id"]>("marketing");
  const [subject, setSubject] = useState(editCampaign?.subject ?? template?.subject ?? "");
  const verifiedDomains = data.domains.filter((domain) => domain.status === "verified");
  const [fromDomain, setFromDomain] = useState(verifiedDomains[0]?.domain ?? "");
  const [fromName, setFromName] = useState(data.settings.fromName || "DUMAH");
  const [replyTo, setReplyTo] = useState(data.settings.replyTo);
  const [tracking, setTracking] = useState("project");
  const [body, setBody] = useState(editCampaign?.content ?? template?.content ?? "");
  const [mode, setMode] = useState<"visual" | "html">("visual");
  const [saving, setSaving] = useState(false);
  const [previewAs, setPreviewAs] = useState("none");

  const contactPreview = useMemo(() => data.contacts[0], [data.contacts]);
  const previewName = previewAs === "none" || !contactPreview ? "" : `${contactPreview.firstName} ${contactPreview.lastName}`.trim();
  const audienceCount = 74541 + data.contacts.length;

  async function submit(action: "draft" | "sent") {
    if (!name.trim() || !subject.trim()) {
      notify("Add a campaign name and subject line first.", "error");
      return;
    }
    setSaving(true);
    try {
      const payload = { name, subject, audience: "All subscribed contacts", content: body, status: action };
      if (editCampaign) {
        await apiRequest(`/api/campaigns/${editCampaign.id}`, { method: "PATCH", body: JSON.stringify({ ...payload, recipients: action === "sent" ? audienceCount : editCampaign.recipients }) });
      } else {
        await apiRequest("/api/campaigns", { method: "POST", body: JSON.stringify(payload) });
      }
      await onSaved();
      notify(action === "sent" ? "Campaign sent to your subscribed contacts." : "Campaign saved as a draft.");
    } catch (error) {
      notify((error as Error).message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void submit("draft");
      }}
    >
      <header style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <button type="button" className="icon-btn" onClick={onBack} aria-label="Back to campaigns"><ArrowLeft size={17} /></button>
        <div>
          <h1 className="page-title" style={{ fontSize: 21 }}>{editCampaign ? "Edit campaign" : "Create campaign"}</h1>
          <p className="page-sub">A one-off email sent to a list of contacts.</p>
        </div>
      </header>

      <div className="create-grid">
        <section className="panel panel-pad">
          <h2 className="panel-title" style={{ marginBottom: 13 }}>Basic information</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label className="field">Campaign name *<input autoFocus required className="input" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g., Spring sale announcement" /></label>
            <label className="field">Description<input className="input" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="e.g., Q2 launch, list A" /></label>
          </div>
        </section>

        <section className="panel panel-pad">
          <h2 className="panel-title" style={{ marginBottom: 13 }}>Campaign type</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {campaignTypes.map((option) => (
              <button key={option.id} type="button" role="radio" aria-checked={type === option.id} className={classNames("radio-card", type === option.id && "selected")} onClick={() => setType(option.id)}>
                <span className="radio-dot" />
                <span>
                  <strong>{option.name}</strong>
                  <span>{option.description}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <section className="panel panel-pad">
        <h2 className="panel-title" style={{ marginBottom: 13 }}>Email settings</h2>
        <label className="field">Subject line *<input required className="input" value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="e.g., {{firstName}}, our spring sale is on" /></label>
        <div className="field-row" style={{ marginTop: 13 }}>
          <label className="field">
            From email *{" "}
            <span style={{ display: "flex", gap: 8 }}>
              <span className="search-input" style={{ flex: 1, cursor: "pointer" }}>
                <Mail size={13} />
                <select value={fromDomain} onChange={(event) => setFromDomain(event.target.value)} style={{ background: "transparent", border: "none", outline: "none", fontSize: 12, color: "#c9c9c9", width: "100%" }} aria-label="From domain">
                  {verifiedDomains.length === 0 && <option value="" style={{ background: "#1b1b1b" }}>hello@…</option>}
                  {verifiedDomains.map((domain) => <option key={domain.id} value={domain.domain} style={{ background: "#1b1b1b" }}>hello@{domain.domain}</option>)}
                </select>
                <ChevronDown size={12} />
              </span>
              <span className="search-input" style={{ cursor: "pointer", width: 150 }}>
                <select value={verifiedDomains.length > 0 ? "verified" : "none"} disabled style={{ background: "transparent", border: "none", outline: "none", fontSize: 12, color: "#9d9d9d", width: "100%" }} aria-label="Domain status">
                  <option value="verified" style={{ background: "#1b1b1b" }}>Verified domain</option>
                  <option value="none" style={{ background: "#1b1b1b" }}>No verified domain</option>
                </select>
                <ChevronDown size={12} />
              </span>
            </span>
            {verifiedDomains.length === 0 && (
              <button type="button" className="help-warn" style={{ marginTop: 6, textDecoration: "underline", textUnderlineOffset: 3 }} onClick={onGoDomains}>
                <span style={{ width: 12, display: "inline-block" }}>⚠</span> Verify a domain to choose a sender.
              </button>
            )}
          </label>
          <label className="field">From name<input className="input" value={fromName} onChange={(event) => setFromName(event.target.value)} placeholder="DUMAH" /></label>
        </div>
        <div className="field-row" style={{ marginTop: 13 }}>
          <label className="field">Reply-To email<input type="email" className="input" value={replyTo} onChange={(event) => setReplyTo(event.target.value)} placeholder="hello@yourdomain.com" /></label>
          <div />
        </div>
        <div style={{ borderTop: "1px solid var(--border)", marginTop: 14, paddingTop: 14, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#dcdcdc" }}>Open and click tracking</div>
            <p className="help" style={{ marginTop: 3 }}>With tracking off, this campaign&rsquo;s results won&rsquo;t show opens or clicks.</p>
          </div>
          <label className="search-input" style={{ cursor: "pointer", width: 210 }}>
            <select value={tracking} onChange={(event) => setTracking(event.target.value)} style={{ background: "transparent", border: "none", outline: "none", fontSize: 12, color: "#c9c9c9", width: "100%" }} aria-label="Tracking">
              <option value="project" style={{ background: "#1b1b1b" }}>Project setting (Enabled)</option>
              <option value="always" style={{ background: "#1b1b1b" }}>Always track</option>
              <option value="never" style={{ background: "#1b1b1b" }}>Never track</option>
            </select>
            <ChevronDown size={12} />
          </label>
        </div>
      </section>

      <section className="panel">
        <div className="editor-tabs">
          <div className="segmented" role="tablist" aria-label="Editor mode">
            <button type="button" role="tab" aria-selected={mode === "visual"} className={classNames(mode === "visual" && "active")} onClick={() => setMode("visual")} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Type size={12} />Visual</button>
            <button type="button" role="tab" aria-selected={mode === "html"} className={classNames(mode === "html" && "active")} onClick={() => setMode("html")} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Code size={12} />HTML</button>
          </div>
          <label className="search-input" style={{ cursor: "pointer", width: 190 }}>
            <span style={{ fontSize: 11, color: "#8b8b8b" }}>Preview as:</span>
            <select value={previewAs} onChange={(event) => setPreviewAs(event.target.value)} style={{ background: "transparent", border: "none", outline: "none", fontSize: 12, color: "#c9c9c9", width: "100%" }} aria-label="Preview as contact">
              <option value="none" style={{ background: "#1b1b1b" }}>No preview</option>
              {data.contacts.slice(0, 4).map((contact) => <option key={contact.id} value={contact.id} style={{ background: "#1b1b1b" }}>{contact.firstName} {contact.lastName}</option>)}
            </select>
            <ChevronDown size={12} />
          </label>
        </div>
        <div className="toolbar-strip" aria-hidden="true">
          {toolbarIcons.map((Icon, index) => (
            <button key={index} type="button" className="icon-btn" tabIndex={-1}><Icon size={12} /></button>
          ))}
          <Minus size={12} style={{ color: "#3a3a3a", margin: "0 4px" }} />
          <span style={{ fontSize: 10, color: "#6f6f6f", fontFamily: "var(--font-mono)" }}>H1 H2 H3</span>
        </div>
        <div style={{ padding: 12 }}>
          {mode === "visual" ? (
            <div className="editor-surface">
              <h4>{subject ? subject.replace(/\{\{firstName\}\}/g, previewName || "there") : "Your next email starts here"}</h4>
              {previewName && <p style={{ fontSize: 11, color: "#8a8a84", marginTop: 4 }}>Previewing as {previewName}</p>}
              <textarea
                className="editor-textarea"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Write something only you would send…"
                aria-label="Email body"
              />
            </div>
          ) : (
            <textarea
              className="textarea mono"
              style={{ minHeight: 300, background: "#141414", fontSize: 11.5 }}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="<html>…</html>"
              aria-label="Email HTML"
            />
          )}
        </div>
        <div className="form-actions" style={{ justifyContent: "space-between" }}>
          <span className="help" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Check size={11} />Drafts save to your project — nothing sends until you say so.</span>
          <span style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => void submit("draft")}>Save draft</button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void submit("sent")}><Send size={13} />{saving ? "Sending…" : "Create campaign"}</button>
          </span>
        </div>
      </section>
    </form>
  );
}
