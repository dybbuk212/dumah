"use client";

import { ArrowRight, LayoutTemplate, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { DashboardData, Template } from "@/lib/types";
import { EmptyState, Modal, classNames } from "@/components/ui";

export function TemplatesView({
  data,
  onUseTemplate,
}: {
  data: DashboardData;
  onUseTemplate: (template: Template) => void;
}) {
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Template | null>(null);

  const categories = useMemo(() => Array.from(new Set(data.templates.map((template) => template.category))), [data.templates]);
  const filtered = useMemo(
    () => data.templates.filter((template) => (category === "all" || template.category === category) && `${template.name} ${template.subject}`.toLowerCase().includes(query.toLowerCase())),
    [data.templates, category, query],
  );

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Templates</h1>
          <p className="page-sub">Saved starting points for the emails you send most often.</p>
        </div>
      </header>

      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div className="tabbar" role="tablist" aria-label="Template category">
          <button className={classNames("tab", category === "all" && "active")} onClick={() => setCategory("all")}>All</button>
          {categories.map((item) => (
            <button key={item} className={classNames("tab", category === item && "active")} onClick={() => setCategory(item)}>{item}</button>
          ))}
        </div>
        <label className="search-input" style={{ flex: 1, minWidth: 180 }}>
          <Search size={13} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search templates…" aria-label="Search templates" />
        </label>
      </div>

      {filtered.length === 0 ? (
        <section className="panel">
          <EmptyState icon={<LayoutTemplate size={19} strokeWidth={1.6} />} title="No templates match your search" description="Try another category, or start from a blank campaign." />
        </section>
      ) : (
        <div className="template-grid">
          {filtered.map((template) => (
            <article key={template.id} className="template-card">
              <button className={classNames("template-artwork", `art-${template.accent}`)} style={{ cursor: "pointer", width: "100%", border: "none" }} onClick={() => setSelected(template)} aria-label={`Preview ${template.name}`}>
                <span style={{ display: "contents" }}>
                  <span className="template-email">
                    <span className="brand-line"><span style={{ color: "#8a8a84" }}>✦</span>DUMAH</span>
                    <span className="subject-line">{template.subject}</span>
                    <span className="body-line" />
                    <span className="body-line short" />
                    <span className="cta-line" />
                  </span>
                </span>
              </button>
              <div className="template-card-body">
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
                  <div>
                    <h3 style={{ fontSize: 12.5, fontWeight: 630, color: "#ededed" }}>{template.name}</h3>
                    <p style={{ fontSize: 10.5, color: "#6f6f6f", marginTop: 2 }}>{template.category}</p>
                  </div>
                  <button className="text-link" onClick={() => onUseTemplate(template)}>Use template <ArrowRight size={12} /></button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected?.name ?? "Template"} description={selected?.subject} wide>
        {selected && (
          <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className={classNames("template-artwork", `art-${selected.accent}`)} style={{ borderRadius: 9, height: 190 }}>
              <div className="template-email" style={{ transform: "none", width: "62%" }}>
                <span className="brand-line"><span style={{ color: "#8a8a84" }}>✦</span>DUMAH</span>
                <span className="subject-line" style={{ fontSize: 16 }}>{selected.subject}</span>
                <span className="body-line" /><span className="body-line" /><span className="body-line short" />
                <span className="cta-line" />
              </div>
            </div>
            <p style={{ fontSize: 12, color: "#a5a5a5", lineHeight: 1.7, whiteSpace: "pre-line" }}>{selected.content}</p>
            <div className="info-banner"><LayoutTemplate size={14} /><span>Your project branding — logo, default from-name and footer — is applied automatically when you start a campaign from this template.</span></div>
          </div>
        )}
        <div className="modal-foot">
          <button className="btn btn-ghost" onClick={() => setSelected(null)}>Close</button>
          <button className="btn btn-primary" onClick={() => { if (selected) onUseTemplate(selected); setSelected(null); }}>Use this template <ArrowRight size={13} /></button>
        </div>
      </Modal>
    </>
  );
}
