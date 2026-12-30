"use client";

import {
  ArrowRight,
  ChevronDown,
  GitBranch,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  Workflow,
  Zap,
  Mail,
  Clock,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { DashboardData, Workflow as WorkflowType } from "@/lib/types";
import { apiRequest } from "@/lib/client";
import { EmptyState, Modal, StatusPill, classNames, formatNumber, relativeTime } from "@/components/ui";

type Notify = (message: string, tone?: "success" | "error") => void;

const triggerEvents = [
  "event.user.signed_up",
  "event.user.email.open",
  "event.user.email.click",
  "event.user.order.completed",
  "event.user.inactive_60_days",
  "event.user.birthday",
];

export function WorkflowsView({
  data,
  onRefresh,
  notify,
}: {
  data: DashboardData;
  onRefresh: () => Promise<void>;
  notify: Notify;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | WorkflowType["status"]>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [trigger, setTrigger] = useState(triggerEvents[0]);
  const [whoCanEnter, setWhoCanEnter] = useState<"once" | "always" | "period">("once");
  const [saving, setSaving] = useState(false);
  const [menu, setMenu] = useState<number | null>(null);

  const filtered = useMemo(
    () => data.workflows.filter((workflow) => {
      const matchesStatus = status === "all" || workflow.status === status;
      const matchesQuery = `${workflow.name} ${workflow.description} ${workflow.trigger}`.toLowerCase().includes(query.toLowerCase());
      return matchesStatus && matchesQuery;
    }),
    [data.workflows, query, status],
  );

  async function createWorkflow(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await apiRequest("/api/workflows", {
        method: "POST",
        body: JSON.stringify({ name, description, trigger: `${trigger} · ${whoCanEnter}` }),
      });
      await onRefresh();
      setCreateOpen(false);
      setName("");
      setDescription("");
      setTrigger(triggerEvents[0]);
      setWhoCanEnter("once");
      notify("Workflow created. Add steps when you’re ready.");
    } catch (error) {
      notify((error as Error).message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function setWorkflowStatus(workflow: WorkflowType, next: WorkflowType["status"]) {
    try {
      await apiRequest(`/api/workflows/${workflow.id}`, { method: "PATCH", body: JSON.stringify({ status: next }) });
      await onRefresh();
      notify(`${workflow.name} is now ${next}.`);
    } catch (error) {
      notify((error as Error).message, "error");
    }
    setMenu(null);
  }

  async function deleteWorkflow(workflow: WorkflowType) {
    try {
      await apiRequest(`/api/workflows/${workflow.id}`, { method: "DELETE" });
      await onRefresh();
      notify("Workflow deleted.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
    setMenu(null);
  }

  const whoCanEnterOptions = [
    { id: "once", title: "Once per contact", description: "A contact goes through this workflow one time, ever." },
    { id: "always", title: "Every time the event fires", description: "A contact enters again each time, even while an earlier run is still waiting." },
    { id: "period", title: "At most once per period", description: "Extra events within the period are ignored, so you can track the event as often as it happens." },
  ] as const;

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Workflows</h1>
          <p className="page-sub">Automated emails triggered by contact events.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setCreateOpen(true)}><Plus size={14} />Create workflow</button>
      </header>

      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <label className="search-input" style={{ flex: 1, minWidth: 220 }}>
          <Search size={13} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search workflows…" aria-label="Search workflows" />
        </label>
        <label className="search-input" style={{ cursor: "pointer" }}>
          <select value={status} onChange={(event) => setStatus(event.target.value as "all" | WorkflowType["status"])} style={{ background: "transparent", border: "none", outline: "none", fontSize: 12, color: "#c9c9c9" }} aria-label="Filter by status">
            <option value="all" style={{ background: "#1b1b1b" }}>Status: All</option>
            <option value="active" style={{ background: "#1b1b1b" }}>Active</option>
            <option value="paused" style={{ background: "#1b1b1b" }}>Paused</option>
            <option value="draft" style={{ background: "#1b1b1b" }}>Draft</option>
          </select>
          <ChevronDown size={12} />
        </label>
      </div>

      {filtered.length === 0 ? (
        <section className="panel">
          <EmptyState
            icon={<Workflow size={19} strokeWidth={1.6} />}
            title={query ? "No workflows match your search" : "No workflows yet"}
            description="Automate emails triggered by contact events."
            action={<button className="btn btn-primary" onClick={() => setCreateOpen(true)}><Plus size={14} />Create workflow</button>}
          />
        </section>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(330px, 1fr))", gap: 12 }}>
          {filtered.map((workflow, index) => (
            <article key={workflow.id} className="panel panel-pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                  <span className="stat-icon" style={{ width: 34, height: 34, borderRadius: 9 }}>
                    {index % 3 === 0 ? <Zap size={16} strokeWidth={1.7} /> : index % 3 === 1 ? <GitBranch size={16} strokeWidth={1.7} /> : <Mail size={16} strokeWidth={1.7} />}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ fontSize: 13, fontWeight: 630, color: "#ededed" }}>{workflow.name}</h3>
                    <p style={{ fontSize: 10.5, color: "#6f6f6f", marginTop: 2 }}>Trigger: <span className="mono" style={{ fontSize: 9.5 }}>{workflow.trigger.split(" ·")[0]}</span></p>
                  </div>
                </div>
                <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 6 }}>
                  <StatusPill status={workflow.status} />
                  <button className="icon-btn" aria-label="Workflow actions" onClick={() => setMenu(menu === workflow.id ? null : workflow.id)}><MoreHorizontal size={15} /></button>
                  {menu === workflow.id && (
                    <div className="project-menu" style={{ top: "100%", left: "auto", right: 0, width: 190 }}>
                      <button className="project-menu-item" onClick={() => setWorkflowStatus(workflow, workflow.status === "active" ? "paused" : "active")}>
                        <Zap size={13} />{workflow.status === "active" ? "Pause workflow" : "Activate workflow"}
                      </button>
                      <button className="project-menu-item" onClick={() => deleteWorkflow(workflow)} style={{ color: "#ff8f8f" }}><Trash2 size={13} />Delete workflow</button>
                    </div>
                  )}
                </div>
              </div>
              <p style={{ fontSize: 11.5, color: "#9d9d9d", lineHeight: 1.6 }}>{workflow.description}</p>
              <div className="flow-canvas" style={{ marginTop: "auto" }}>
                <div className="flow-node" style={{ padding: "9px 12px" }}>
                  <span className="flow-node-icon" style={{ width: 28, height: 28 }}><Zap size={13} /></span>
                  <span style={{ fontSize: 10.5, color: "#b8b8b8" }}>Trigger fires</span>
                </div>
                <div className="flow-connector" />
                <div className="flow-node" style={{ padding: "9px 12px" }}>
                  <span className="flow-node-icon" style={{ width: 28, height: 28 }}><Mail size={13} /></span>
                  <span style={{ fontSize: 10.5, color: "#b8b8b8" }}>Send email · step 1 of {workflow.steps}</span>
                </div>
                <div className="flow-connector" />
                <div className="flow-node" style={{ padding: "9px 12px" }}>
                  <span className="flow-node-icon" style={{ width: 28, height: 28 }}><Clock size={13} /></span>
                  <span style={{ fontSize: 10.5, color: "#b8b8b8" }}>Wait · delay before next step</span>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: "1px solid var(--border)", paddingTop: 11, gap: 10 }}>
                <div style={{ display: "flex", gap: 16 }}>
                  <div><div style={{ fontSize: 9, color: "#6f6f6f", textTransform: "uppercase", letterSpacing: 0.6 }}>Entered</div><div style={{ fontSize: 13, fontWeight: 650 }}>{formatNumber(workflow.entered)}</div></div>
                  <div><div style={{ fontSize: 9, color: "#6f6f6f", textTransform: "uppercase", letterSpacing: 0.6 }}>Completed</div><div style={{ fontSize: 13, fontWeight: 650 }}>{formatNumber(workflow.completed)}</div></div>
                </div>
                <span className="help">Updated {relativeTime(workflow.updatedAt)}</span>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create new workflow">
        <form onSubmit={createWorkflow}>
          <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 13 }}>
            <label className="field">Name *<input autoFocus required className="input" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g., Welcome sequence" /></label>
            <label className="field">Description<textarea className="textarea" rows={2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="e.g., Three emails over the first week" /></label>
            <label className="field">
              Trigger event *
              <select className="select" value={trigger} onChange={(event) => setTrigger(event.target.value)}>
                {triggerEvents.map((eventName) => <option key={eventName} value={eventName}>{eventName}</option>)}
              </select>
              <span className="help">The event that triggers this workflow to start for a contact</span>
            </label>
            <div className="field">
              <span>Who can enter</span>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {whoCanEnterOptions.map((option) => (
                  <button key={option.id} type="button" role="radio" aria-checked={whoCanEnter === option.id} className={classNames("radio-card", whoCanEnter === option.id && "selected")} onClick={() => setWhoCanEnter(option.id)}>
                    <span className="radio-dot" />
                    <span>
                      <strong>{option.title}</strong>
                      <span>{option.description}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Creating…" : "Create workflow"}<ArrowRight size={13} /></button>
          </div>
        </form>
      </Modal>
    </>
  );
}
