"use client";

import {
  Check,
  ChevronDown,
  Download,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  Upload,
  UserMinus,
  Users,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { Contact, DashboardData } from "@/lib/types";
import { CONTACT_TOTAL } from "@/lib/types";
import { apiRequest } from "@/lib/client";
import { Avatar, StatusPill, classNames, formatDate, formatNumber, relativeTime, Modal } from "@/components/ui";
import { Pencil } from "lucide-react";

type Notify = (message: string, tone?: "success" | "error") => void;

export function ContactsView({
  data,
  onRefresh,
  notify,
}: {
  data: DashboardData;
  onRefresh: () => Promise<void>;
  notify: Notify;
}) {
  const [query, setQuery] = useState("");
  const [segment, setSegment] = useState("all");
  const [selected, setSelected] = useState<number[]>([]);
  const [menu, setMenu] = useState<number | null>(null);
  const [importing, setImporting] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [newSegment, setNewSegment] = useState("Newsletter");
  const fileRef = useRef<HTMLInputElement>(null);

  const segmentOptions = useMemo(() => Array.from(new Set(data.contacts.map((contact) => contact.segment))), [data.contacts]);
  const filtered = useMemo(
    () => data.contacts.filter((contact) => {
      const matchesQuery = `${contact.firstName} ${contact.lastName} ${contact.email}`.toLowerCase().includes(query.toLowerCase());
      return matchesQuery && (segment === "all" || contact.segment === segment);
    }),
    [data.contacts, query, segment],
  );

  async function updateStatus(contact: Contact, status: Contact["status"]) {
    try {
      await apiRequest(`/api/contacts/${contact.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      await onRefresh();
      notify(`${contact.firstName} is now ${status}.`);
    } catch (error) {
      notify((error as Error).message, "error");
    }
    setMenu(null);
  }

  async function deleteContact(contact: Contact) {
    try {
      await apiRequest(`/api/contacts/${contact.id}`, { method: "DELETE" });
      await onRefresh();
      notify(`${contact.firstName} was removed.`);
    } catch (error) {
      notify((error as Error).message, "error");
    }
    setMenu(null);
  }

  async function bulkUnsubscribe() {
    try {
      await Promise.all(selected.map((id) => apiRequest(`/api/contacts/${id}`, { method: "PATCH", body: JSON.stringify({ status: "unsubscribed" }) })));
      await onRefresh();
      notify(`${selected.length} contacts unsubscribed.`);
      setSelected([]);
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  function exportCsv() {
    const rows = [
      ["Email", "First name", "Last name", "Status", "Segment"],
      ...filtered.map((contact) => [contact.email, contact.firstName, contact.lastName, contact.status, contact.segment]),
    ];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "dumah-contacts.csv";
    link.click();
    URL.revokeObjectURL(url);
    notify(`${filtered.length} contacts exported.`);
  }

  async function importCsv(file: File) {
    setImporting(true);
    try {
      const text = await file.text();
      const [header, ...rows] = text.split(/\r?\n/).filter(Boolean);
      const columns = header.split(",").map((column) => column.trim().toLowerCase());
      let count = 0;
      for (const row of rows) {
        const values = row.split(",").map((value) => value.trim().replace(/^"|"$/g, ""));
        const record = Object.fromEntries(columns.map((column, index) => [column, values[index] ?? ""]));
        if (!record.email) continue;
        await apiRequest("/api/contacts", {
          method: "POST",
          body: JSON.stringify({
            email: record.email,
            firstName: record.firstname || record.first_name || record.email.split("@")[0],
            lastName: record.lastname || record.last_name || "",
            segment: record.segment || "Newsletter",
          }),
        });
        count += 1;
      }
      await onRefresh();
      notify(`${count} contacts imported successfully.`);
    } catch (error) {
      notify((error as Error).message, "error");
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function addContact(event: React.FormEvent) {
    event.preventDefault();
    try {
      await apiRequest("/api/contacts", {
        method: "POST",
        body: JSON.stringify({ firstName, lastName, email, segment: newSegment }),
      });
      await onRefresh();
      setAddOpen(false);
      setFirstName("");
      setLastName("");
      setEmail("");
      notify("Contact added to your audience.");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  }

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Contacts</h1>
          <p className="page-sub">{formatNumber(CONTACT_TOTAL + data.contacts.length)} people in this project. Know them, segment them, respect their inbox.</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input ref={fileRef} type="file" accept=".csv" hidden onChange={(event) => event.target.files?.[0] && importCsv(event.target.files[0])} />
          <button className="btn btn-ghost" disabled={importing} onClick={() => fileRef.current?.click()}><Upload size={14} />{importing ? "Importing…" : "Import"}</button>
          <button className="btn btn-primary" onClick={() => setAddOpen(true)}><Plus size={14} />Add contact</button>
        </div>
      </header>

      <section className="panel">
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", borderBottom: "1px solid var(--border)", flexWrap: "wrap" }}>
          <label className="search-input" style={{ flex: 1, minWidth: 220 }}>
            <Search size={13} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or email…" aria-label="Search contacts" />
          </label>
          <label className="search-input" style={{ cursor: "pointer" }}>
            <select value={segment} onChange={(event) => setSegment(event.target.value)} style={{ background: "transparent", border: "none", outline: "none", fontSize: 12, color: "#c9c9c9" }} aria-label="Filter by segment">
              <option value="all" style={{ background: "#1b1b1b" }}>All segments</option>
              {segmentOptions.map((option) => <option key={option} value={option} style={{ background: "#1b1b1b" }}>{option}</option>)}
            </select>
            <ChevronDown size={12} />
          </label>
          <button className="text-link" onClick={exportCsv}><Download size={13} />Export</button>
        </div>

        {selected.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "8px 14px", background: "#1e241c", borderBottom: "1px solid #2a3527", fontSize: 11.5, color: "#a9c89d" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Check size={12} />{selected.length} selected</span>
            <button onClick={bulkUnsubscribe} style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#cfe3c4", fontSize: 11.5, fontWeight: 600 }}><UserMinus size={12} />Unsubscribe</button>
            <button onClick={() => setSelected([])} style={{ color: "#8b8b8b", fontSize: 11.5 }}>Clear selection</button>
          </div>
        )}

        <div className="dtable-wrap">
          <table className="dtable">
            <thead>
              <tr>
                <th style={{ width: 34 }}><input type="checkbox" aria-label="Select all contacts" checked={filtered.length > 0 && selected.length === filtered.length} onChange={(event) => setSelected(event.target.checked ? filtered.map((contact) => contact.id) : [])} /></th>
                <th>Contact</th>
                <th>Status</th>
                <th>Segment</th>
                <th>Last active</th>
                <th>Added</th>
                <th style={{ width: 40 }} />
              </tr>
            </thead>
            <tbody>
              {filtered.map((contact) => (
                <tr key={contact.id} className={classNames(selected.includes(contact.id) && "row-selected")}>
                  <td><input type="checkbox" aria-label={`Select ${contact.firstName}`} checked={selected.includes(contact.id)} onChange={(event) => setSelected(event.target.checked ? [...selected, contact.id] : selected.filter((id) => id !== contact.id))} /></td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <Avatar name={`${contact.firstName} ${contact.lastName}`} size="sm" />
                      <span>
                        <strong>{contact.firstName} {contact.lastName}</strong>
                        <span className="row-muted" style={{ display: "block" }}>{contact.email}</span>
                      </span>
                    </div>
                  </td>
                  <td><StatusPill status={contact.status} /></td>
                  <td>{contact.segment}</td>
                  <td className="row-muted">{relativeTime(contact.lastActiveAt)}</td>
                  <td className="row-muted">{formatDate(contact.createdAt)}</td>
                  <td style={{ position: "relative", textAlign: "right" }}>
                    <button className="icon-btn" onClick={() => setMenu(menu === contact.id ? null : contact.id)} aria-label="Contact actions"><MoreHorizontal size={15} /></button>
                    {menu === contact.id && (
                      <div className="project-menu" style={{ top: "100%", left: "auto", right: 8, width: 190 }}>
                        <button className="project-menu-item" onClick={() => updateStatus(contact, "subscribed")}><Check size={13} />Mark subscribed</button>
                        <button className="project-menu-item" onClick={() => updateStatus(contact, "unsubscribed")}><UserMinus size={13} />Unsubscribe</button>
                        <button className="project-menu-item" onClick={() => deleteContact(contact)} style={{ color: "#ff8f8f" }}><Trash2 size={13} />Delete contact</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div className="empty" style={{ padding: "34px 20px" }}>
              <div className="empty-icon"><Users size={18} strokeWidth={1.6} /></div>
              <h3>No contacts found</h3>
              <p>Try a different search, or import your audience from a CSV file.</p>
            </div>
          )}
        </div>
      </section>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add a contact" description="A new person to share your stories with.">
        <form onSubmit={addContact}>
          <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="field-row">
              <label className="field">First name<input autoFocus required className="input" value={firstName} onChange={(event) => setFirstName(event.target.value)} placeholder="Ava" /></label>
              <label className="field">Last name<input className="input" value={lastName} onChange={(event) => setLastName(event.target.value)} placeholder="Wilson" /></label>
            </div>
            <label className="field">Email address<input required type="email" className="input" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="ava@example.com" /></label>
            <label className="field">Segment<select className="select" value={newSegment} onChange={(event) => setNewSegment(event.target.value)}>{["Newsletter", "Engaged", "Customers", "VIP"].map((option) => <option key={option}>{option}</option>)}</select></label>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setAddOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary"><Pencil size={13} />Add contact</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
