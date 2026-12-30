"use client";

import { ArrowRight, Layers, List, Plus, Search, Trash2, LayoutGrid, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { Contact, DashboardData, SegmentRule } from "@/lib/types";
import { apiRequest } from "@/lib/client";
import { classNames, formatNumber, Modal, EmptyState } from "@/components/ui";

type Notify = (message: string, tone?: "success" | "error") => void;

function countMatches(contacts: Contact[], rules: SegmentRule[], type: "rules" | "manual") {
  // Hand-picking contacts isn't built yet, so an empty manual segment matches nobody.
  if (type === "manual" && rules.length === 0) return 0;
  return contacts.filter((contact) =>
    rules.every((rule) => {
      const actual = (rule.field === "emailDomain" ? contact.email.split("@")[1] ?? "" : contact[rule.field]).toLowerCase();
      const wanted = rule.value.trim().toLowerCase();
      if (rule.operator === "contains") return actual.includes(wanted);
      return rule.operator === "is" ? actual === wanted : actual !== wanted;
    }),
  ).length;
}

const fieldLabels = { segment: "Segment", status: "Status", emailDomain: "Email domain" } as const;
const operatorLabels = { is: "is", is_not: "is not", contains: "contains" } as const;

export function SegmentsView({
  data,
  onRefresh,
  notify,
}: {
  data: DashboardData;
  onRefresh: () => Promise<void>;
  notify: Notify;
}) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<"rules" | "manual">("rules");
  const [rules, setRules] = useState<SegmentRule[]>([{ field: "segment", operator: "is", value: "Newsletter" }]);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(
    () => data.segments.filter((segment) => `${segment.name} ${segment.description}`.toLowerCase().includes(query.toLowerCase())),
    [data.segments, query],
  );

  async function createSegment(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await apiRequest("/api/segments", {
        method: "POST",
        body: JSON.stringify({ name, description, type, rules: type === "rules" ? rules : [] }),
      });
      await onRefresh();
      setCreateOpen(false);
      setName("");
      setDescription("");
      setRules([{ field: "segment", operator: "is", value: "Newsletter" }]);
      notify("Segment created.");
    } catch (error) {
      notify((error as Error).message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function deleteSegment(id: number, segmentName: string) {
    try {
      await apiRequest(`/api/segments/${id}`, { method: "DELETE" });
      await onRefresh();
      notify(`${segmentName} deleted.`);
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Segments</h1>
          <p className="page-sub">Groups of contacts, defined by filters or picked by hand.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setCreateOpen(true)}><Plus size={14} />Create segment</button>
      </header>

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <label className="search-input" style={{ flex: 1 }}>
          <Search size={13} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or rule…" aria-label="Search segments" />
        </label>
        <div className="segmented" role="group" aria-label="Toggle view">
          <button className={classNames(view === "grid" && "active")} onClick={() => setView("grid")} aria-label="Grid view"><LayoutGrid size={13} /></button>
          <button className={classNames(view === "list" && "active")} onClick={() => setView("list")} aria-label="List view"><List size={13} /></button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <section className="panel">
          <EmptyState
            icon={<Layers size={19} strokeWidth={1.6} />}
            title={query ? "No segments match your search" : "No segments yet"}
            description="Group contacts by attributes to target specific audiences."
            action={<button className="btn btn-primary" onClick={() => setCreateOpen(true)}><Plus size={14} />Create segment</button>}
          />
        </section>
      ) : (
        <div className={view === "grid" ? "template-grid" : undefined} style={view === "list" ? { display: "flex", flexDirection: "column", gap: 10 } : undefined}>
          {filtered.map((segment) => {
            const count = countMatches(data.contacts, segment.rules, segment.type);
            const share = count / Math.max(data.contacts.length, 1);
            return (
              <article key={segment.id} className="panel" style={view === "list" ? { display: "flex", alignItems: "center", gap: 16, padding: "13px 16px" } : { padding: "16px", display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, width: "100%" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                    <span className="stat-icon" style={{ width: 34, height: 34, borderRadius: 9 }}><Layers size={16} strokeWidth={1.7} /></span>
                    <div style={{ minWidth: 0 }}>
                      <h3 style={{ fontSize: 13, fontWeight: 630, color: "#ededed" }}>{segment.name}</h3>
                      <p style={{ fontSize: 10.5, color: "#6f6f6f", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{segment.description || (segment.type === "manual" ? "Hand-picked contacts" : "Rule-based audience")}</p>
                    </div>
                  </div>
                  <button className="icon-btn" aria-label={`Delete ${segment.name}`} onClick={() => deleteSegment(segment.id, segment.name)}><Trash2 size={14} /></button>
                </div>
                <div style={{ width: "100%" }}>
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 6 }}>
                    <strong style={{ fontFamily: "var(--font-display)", fontSize: 17, letterSpacing: "-0.4px" }}>{formatNumber(count)}</strong>
                    <span className="pill">{segment.type === "manual" ? "Manual" : "Rules"}</span>
                  </div>
                  <div className="usage-bar"><i style={{ width: `${Math.max(4, share * 100)}%` }} /></div>
                  <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                    {segment.type === "rules" && segment.rules.slice(0, 3).map((rule, index) => (
                      <span key={index} className="pill" style={{ textTransform: "none", fontWeight: 500 }}>{fieldLabels[rule.field]} {operatorLabels[rule.operator]} “{rule.value}”</span>
                    ))}
                    {segment.rules.length === 0 && <span className="pill">No rules yet</span>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create segment" description="Group contacts by attributes to target specific audiences." wide>
        <form onSubmit={createSegment}>
          <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="field-row">
              <label className="field">Name *<input autoFocus required className="input" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g., Power readers" /></label>
              <label className="field">Type<select className="select" value={type} onChange={(event) => setType(event.target.value as "rules" | "manual")}><option value="rules">Rules — contacts match filters</option><option value="manual">Manual — pick contacts yourself</option></select></label>
            </div>
            <label className="field">Description<input className="input" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="e.g., Opens 3+ emails a month" /></label>
            {type === "rules" && (
              <div className="field">
                <span>Rules <span style={{ color: "#6f6f6f", fontWeight: 400 }}>— every rule must match (AND)</span></span>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {rules.map((rule, index) => (
                    <div key={index} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1.2fr 30px", gap: 8, alignItems: "center" }}>
                      <select className="select" value={rule.field} onChange={(event) => setRules(rules.map((r, i) => i === index ? { ...r, field: event.target.value as SegmentRule["field"] } : r))} aria-label="Field">
                        {Object.entries(fieldLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                      <select className="select" value={rule.operator} onChange={(event) => setRules(rules.map((r, i) => i === index ? { ...r, operator: event.target.value as SegmentRule["operator"] } : r))} aria-label="Operator">
                        {Object.entries(operatorLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                      <input className="input" value={rule.value} onChange={(event) => setRules(rules.map((r, i) => i === index ? { ...r, value: event.target.value } : r))} placeholder="Value" aria-label="Value" />
                      <button type="button" className="icon-btn" aria-label="Remove rule" onClick={() => setRules(rules.length > 1 ? rules.filter((_, i) => i !== index) : rules)}><X size={13} /></button>
                    </div>
                  ))}
                  <button type="button" className="text-link" style={{ alignSelf: "flex-start" }} onClick={() => setRules([...rules, { field: "segment", operator: "is", value: "Newsletter" }])}><Plus size={12} />Add rule</button>
                </div>
              </div>
            )}
            <div className="info-banner"><Layers size={14} /><span>{type === "rules" ? `${formatNumber(countMatches(data.contacts, rules, type))} contacts match these rules right now.` : "Hand-picking contacts isn't available yet."}</span></div>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Creating…" : "Create segment"}<ArrowRight size={13} /></button>
          </div>
        </form>
      </Modal>
    </>
  );
}
