"use client";

import Image from "next/image";
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Check,
  ChevronsUpDown,
  ChevronDown,
  ChevronUp,
  Globe,
  LayoutDashboard,
  LayoutTemplate,
  Layers,
  Menu,
  Megaphone,
  PanelLeftClose,
  Search,
  Send,
  Settings,
  Trash2,
  Users,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Campaign, DashboardData, DashboardView, SettingsTab, Template } from "@/lib/types";
import { apiRequest } from "@/lib/client";
import { Logo, Modal, classNames, relativeTime } from "@/components/ui";
import { DashboardHome } from "@/components/dashboard/dashboard-view";
import { ActivityView } from "@/components/dashboard/activity-view";
import { AnalyticsView } from "@/components/dashboard/analytics-view";
import { ContactsView } from "@/components/dashboard/contacts-view";
import { SegmentsView } from "@/components/dashboard/segments-view";
import { CampaignsView } from "@/components/dashboard/campaigns-view";
import { CampaignCreateView } from "@/components/dashboard/campaign-create";
import { WorkflowsView } from "@/components/dashboard/workflows-view";
import { TemplatesView } from "@/components/dashboard/templates-view";
import { SettingsView } from "@/components/dashboard/settings-view";

const NAV: Array<{ id: DashboardView; label: string; icon: typeof LayoutDashboard }> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "activity", label: "Activity", icon: Activity },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
];
const AUDIENCE: typeof NAV = [
  { id: "contacts", label: "Contacts", icon: Users },
  { id: "segments", label: "Segments", icon: Layers },
];
const MESSAGING: typeof NAV = [
  { id: "campaigns", label: "Campaigns", icon: Megaphone },
  { id: "workflows", label: "Workflows", icon: Workflow },
  { id: "templates", label: "Templates", icon: LayoutTemplate },
];

const VIEW_SET = new Set<DashboardView>([...NAV.map((item) => item.id), ...AUDIENCE.map((item) => item.id), ...MESSAGING.map((item) => item.id), "settings", "campaign-create"]);

type ToastState = { id: number; message: string; tone: "success" | "error" } | null;

export function Dashboard({ initialData }: { initialData: DashboardData }) {
  const [data, setData] = useState(initialData);
  const [view, setView] = useState<DashboardView>("dashboard");
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("general");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [bannerOpen, setBannerOpen] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsRead, setNotificationsRead] = useState(false);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [createFlow, setCreateFlow] = useState<{ campaign?: Campaign | null; template?: Template | null } | null>(null);
  const [confirmation, setConfirmation] = useState<"reset" | "delete" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);

  const notify = useCallback((message: string, tone: "success" | "error" = "success") => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refresh = useCallback(async () => {
    const next = await apiRequest<DashboardData>("/api/data");
    setData(next);
  }, []);

  const navigate = useCallback((next: DashboardView, opts?: { settingsTab?: SettingsTab }) => {
    setView(next);
    if (opts?.settingsTab) setSettingsTab(opts.settingsTab);
    setPaletteOpen(false);
    setMobileNav(false);
    setNotificationsOpen(false);
    setProjectMenuOpen(false);
    setAccountMenuOpen(false);
    window.history.replaceState(null, "", `#${next}`);
  }, []);

  useEffect(() => {
    const fromHash = window.location.hash.slice(1) as DashboardView;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (VIEW_SET.has(fromHash)) setView(fromHash);
    setCollapsed(window.localStorage.getItem("dumah:sidebar-collapsed") === "1");
    const onHashChange = () => {
      const next = window.location.hash.slice(1) as DashboardView;
      if (VIEW_SET.has(next)) setView(next);
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    window.localStorage.setItem("dumah:sidebar-collapsed", collapsed ? "1" : "0");
  }, [collapsed]);

  const paletteResults = useMemo(() => {
    const query = paletteQuery.trim().toLowerCase();
    const pages = [...NAV, ...AUDIENCE, ...MESSAGING, { id: "settings" as DashboardView, label: "Settings", icon: Settings }].filter((item) => !query || item.label.toLowerCase().includes(query));
    const campaigns = query ? data.campaigns.filter((campaign) => `${campaign.name} ${campaign.subject}`.toLowerCase().includes(query)).slice(0, 4) : [];
    const contacts = query ? data.contacts.filter((contact) => `${contact.firstName} ${contact.lastName} ${contact.email}`.toLowerCase().includes(query)).slice(0, 3) : [];
    return { pages, campaigns, contacts };
  }, [data.campaigns, data.contacts, paletteQuery]);

  const draftCount = data.campaigns.filter((campaign) => campaign.status === "draft" || campaign.status === "scheduled").length;
  const verifiedDomain = data.domains.find((domain) => domain.status === "verified");

  async function runConfirmation() {
    if (!confirmation) return;
    setConfirming(true);
    try {
      await apiRequest(confirmation === "reset" ? "/api/data/reset" : "/api/data/delete", { method: "POST" });
      await refresh();
      setConfirmation(null);
      navigate("dashboard");
      notify(confirmation === "reset" ? "Project data deleted. Keys, domains and billing were kept." : "Project deleted. A fresh Dumah workspace is ready.");
    } catch (error) {
      notify((error as Error).message, "error");
    } finally {
      setConfirming(false);
    }
  }

  const renderNavItem = (item: { id: DashboardView; label: string; icon: typeof LayoutDashboard }) => (
    <button key={item.id} className={classNames("nav-item", view === item.id && "active")} onClick={() => navigate(item.id)} title={collapsed ? item.label : undefined} aria-current={view === item.id ? "page" : undefined}>
      <item.icon size={15} strokeWidth={1.7} />
      <span className="nav-label">{item.label}</span>
      {item.id === "campaigns" && draftCount > 0 && <span className="nav-badge">{draftCount}</span>}
    </button>
  );

  return (
    <div className="app-shell">
      {mobileNav && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}

      <div className="mobile-topbar">
        <button className="icon-btn" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={17} /></button>
        <Logo />
        <button className="icon-btn" onClick={() => navigate("activity")} aria-label="Activity"><Bell size={16} /></button>
      </div>

      <aside className={classNames("sidebar", collapsed && "collapsed", mobileNav && "open")}>
        <div className="sidebar-head">
          <Logo compact={collapsed} />
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
            {!collapsed && <button className="sidebar-icon-btn bell-btn" onClick={() => setNotificationsOpen(!notificationsOpen)} aria-label="Notifications" title="Notifications"><Bell size={16} />{!notificationsRead && <i className="bell-dot" />}</button>}
            {!collapsed && <button className="sidebar-icon-btn" onClick={() => setPaletteOpen(true)} aria-label="Search (⌘K)" title="Search (⌘K)"><Search size={16} /></button>}
            <button className="sidebar-icon-btn" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand" : "Collapse"}><PanelLeftClose size={16} /></button>
          </span>
        </div>

        <div style={{ position: "relative" }}>
          <button className="project-btn" onClick={() => setProjectMenuOpen(!projectMenuOpen)} aria-expanded={projectMenuOpen} aria-label="Switch project" title={collapsed ? data.settings.workspaceName : undefined}>
            <span className="project-chip">D</span>
            <span className="project-meta">
              <strong>{data.settings.workspaceName}</strong>
              <small>{data.settings.plan} plan</small>
            </span>
            {!collapsed && (projectMenuOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />)}
          </button>
          {projectMenuOpen && !collapsed && (
            <div className="project-menu" role="menu">
              <button className="project-menu-item" onClick={() => { setProjectMenuOpen(false); navigate("settings", { settingsTab: "general" }); }}><Zap size={13} />Project settings</button>
              <button className="project-menu-item" onClick={() => { setProjectMenuOpen(false); navigate("settings", { settingsTab: "billing" }); }}><LayoutTemplate size={13} />Billing &amp; plan</button>
              <button className="project-menu-item" onClick={() => { setProjectMenuOpen(false); notify("You’re on the only project in this workspace."); }}><Check size={13} />Switch project</button>
            </div>
          )}
        </div>

        <nav aria-label="Main" style={{ marginTop: 6 }}>
          {NAV.map(renderNavItem)}

          <div className="nav-section">Audience</div>
          {AUDIENCE.map(renderNavItem)}

          <div className="nav-section">Messaging</div>
          {MESSAGING.map(renderNavItem)}

          <div className="nav-section">Configure</div>
          {renderNavItem({ id: "settings", label: "Settings", icon: Settings })}
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-foot">
          <button className="foot-item" onClick={() => notify("Dumah docs ship in this repo — see README.md for setup, D1 migrations and deploys.")}><BookOpen size={15} strokeWidth={1.7} /><span>Documentation</span><ChevronDown size={13} style={{ marginLeft: "auto", transform: "rotate(-90deg)" }} /></button>

          <div style={{ position: "relative" }}>
            <button className="account-row" onClick={() => setAccountMenuOpen(!accountMenuOpen)} aria-expanded={accountMenuOpen} title={collapsed ? "Alex Morgan" : undefined}>
              <span className="account-avatar">AM</span>
              <span className="account-meta">
                <strong>Alex Morgan</strong>
                <small>alex@dumah.email</small>
              </span>
              {!collapsed && <ChevronsUpDown size={13} />}
            </button>
            {accountMenuOpen && !collapsed && (
              <div className="account-menu" role="menu">
                <button className="project-menu-item" onClick={() => { setAccountMenuOpen(false); navigate("settings", { settingsTab: "team" }); }}><Users size={13} />Team &amp; access</button>
                <button className="project-menu-item" onClick={() => { setAccountMenuOpen(false); navigate("settings", { settingsTab: "security" }); }}><Zap size={13} />Security</button>
                <button className="project-menu-item" onClick={() => { setAccountMenuOpen(false); notify("Signed out of this demo workspace. Come back soon."); }}><X size={13} />Sign out</button>
              </div>
            )}
          </div>
        </div>
      </aside>

      <main className={classNames("main", collapsed && "collapsed")}>
        <div className="content" key={`${view}-${settingsTab}`}>
          {bannerOpen && (
            <div className="setup-banner" role="status">
              <span className="setup-icon">{verifiedDomain ? <Check size={14} /> : <Globe size={14} />}</span>
              <span className="setup-text">
                <strong>{verifiedDomain ? `${verifiedDomain.domain} is verified — you’re ready to send.` : "Add your domain to start sending."}</strong>
              </span>
              {!verifiedDomain && (
                <span className="setup-progress">1 of 2 done <span style={{ display: "inline-flex", gap: 3 }}><i style={{ width: 14, height: 3, background: "#4a4a4a", borderRadius: 2 }} /><i style={{ width: 14, height: 3, background: "#4a4a4a", borderRadius: 2 }} /></span></span>
              )}
              {!verifiedDomain && <button className="btn btn-primary btn-xs" onClick={() => navigate("settings", { settingsTab: "domains" })}>Add domain</button>}
              <button className="icon-btn" aria-label="Dismiss" onClick={() => setBannerOpen(false)}><X size={14} /></button>
            </div>
          )}

          {view === "dashboard" && (
            <DashboardHome
              data={data}
              notify={notify}
              onGoActivity={() => navigate("activity")}
              onCreateCampaign={() => { setCreateFlow({}); navigate("campaign-create"); }}
              onManageKeys={() => navigate("settings", { settingsTab: "general" })}
              onAddDomain={() => navigate("settings", { settingsTab: "domains" })}
            />
          )}
          {view === "activity" && <ActivityView data={data} />}
          {view === "analytics" && <AnalyticsView data={data} />}
          {view === "contacts" && <ContactsView data={data} notify={notify} onRefresh={refresh} />}
          {view === "segments" && <SegmentsView data={data} notify={notify} onRefresh={refresh} />}
          {view === "campaigns" && (
            <CampaignsView
              data={data}
              notify={notify}
              onRefresh={refresh}
              onCreateCampaign={() => { setCreateFlow({}); navigate("campaign-create"); }}
              onEditCampaign={(campaign) => { setCreateFlow({ campaign }); navigate("campaign-create"); }}
            />
          )}
          {view === "campaign-create" && (
            <CampaignCreateView
              data={data}
              template={createFlow?.template ?? null}
              editCampaign={createFlow?.campaign ?? null}
              notify={notify}
              onBack={() => navigate("campaigns")}
              onGoDomains={() => navigate("settings", { settingsTab: "domains" })}
              onSaved={async () => {
                setCreateFlow(null);
                await refresh();
                navigate("campaigns");
              }}
            />
          )}
          {view === "workflows" && <WorkflowsView data={data} notify={notify} onRefresh={refresh} />}
          {view === "templates" && <TemplatesView data={data} onUseTemplate={(template) => { setCreateFlow({ template }); navigate("campaign-create"); }} />}
          {view === "settings" && (
            <SettingsView
              data={data}
              tab={settingsTab}
              onTabChange={setSettingsTab}
              notify={notify}
              onRefresh={refresh}
              onRequestReset={() => setConfirmation("reset")}
              onRequestDelete={() => setConfirmation("delete")}
            />
          )}
        </div>
      </main>

      {paletteOpen && (
        <div className="command-backdrop" role="presentation" onMouseDown={() => setPaletteOpen(false)}>
          <div className="command-panel" role="dialog" aria-modal="true" aria-label="Command palette" onMouseDown={(event) => event.stopPropagation()}>
            <div className="command-input">
              <Search size={17} />
              <input autoFocus value={paletteQuery} onChange={(event) => setPaletteQuery(event.target.value)} placeholder="Search pages, campaigns, contacts…" aria-label="Search" onKeyDown={(event) => { if (event.key === "Escape") setPaletteOpen(false); }} />
              <kbd style={{ fontSize: 10, color: "#8b8b8b", border: "1px solid #333", borderRadius: 4, padding: "1px 5px" }}>ESC</kbd>
            </div>
            <div className="command-results">
              {paletteResults.pages.length > 0 && <div className="command-group">Pages</div>}
              {paletteResults.pages.map(({ id, label, icon: Icon }) => (
                <button key={id} className="command-item" onClick={() => { navigate(id); setPaletteQuery(""); }}>
                  <Icon size={15} strokeWidth={1.7} />
                  <span><strong>{label}</strong></span>
                </button>
              ))}
              {paletteResults.campaigns.length > 0 && <div className="command-group">Campaigns</div>}
              {paletteResults.campaigns.map((campaign) => (
                <button key={campaign.id} className="command-item" onClick={() => { setCreateFlow({ campaign }); navigate("campaign-create"); setPaletteQuery(""); }}>
                  <Megaphone size={15} strokeWidth={1.7} />
                  <span><strong>{campaign.name}</strong><span>{campaign.subject}</span></span>
                </button>
              ))}
              {paletteResults.contacts.length > 0 && <div className="command-group">Contacts</div>}
              {paletteResults.contacts.map((contact) => (
                <button key={contact.id} className="command-item" onClick={() => { navigate("contacts"); setPaletteQuery(""); }}>
                  <Users size={15} strokeWidth={1.7} />
                  <span><strong>{contact.firstName} {contact.lastName}</strong><span>{contact.email}</span></span>
                </button>
              ))}
              {paletteResults.pages.length === 0 && paletteResults.campaigns.length === 0 && paletteResults.contacts.length === 0 && (
                <p style={{ padding: "22px 10px", textAlign: "center", color: "#6f6f6f", fontSize: 12 }}>Nothing found for “{paletteQuery}”.</p>
              )}
            </div>
          </div>
        </div>
      )}

      <Modal open={!!confirmation} onClose={() => setConfirmation(null)} title={confirmation === "reset" ? "Reset project data?" : "Delete this project?"} description={confirmation === "reset" ? "Campaigns, contacts, workflows, templates, segments and events will be permanently deleted. Your API keys, domains and billing stay untouched." : "This permanently deletes the project and everything in it — campaigns, contacts, workflows, templates, segments, keys and domains. This can’t be undone."}>
        <div className="panel-body" style={{ display: "flex", alignItems: "center", gap: 13 }}>
          <span className="activity-icon" style={{ background: "var(--red-soft)", borderColor: "rgba(229,72,77,0.35)", color: "#ff7575" }}><Trash2 size={17} /></span>
          <p className="help" style={{ fontSize: 11.5, lineHeight: 1.65 }}>{confirmation === "reset" ? "This is instant and cannot be undone. Export your data from Settings → Data first if you need a copy." : "A brand-new, empty Dumah workspace will be created in its place."}</p>
        </div>
        <div className="modal-foot">
          <button className="btn btn-ghost" onClick={() => setConfirmation(null)}>Cancel</button>
          <button className="btn btn-danger" disabled={confirming} onClick={() => void runConfirmation()}>{confirming ? "Working…" : confirmation === "reset" ? "Reset data" : "Delete project"}</button>
        </div>
      </Modal>

      {notificationsOpen && (
        <div className="project-menu" role="dialog" style={{ position: "fixed", top: 18, right: 18, left: "auto", width: 280, zIndex: 90 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 10px 6px" }}>
            <strong style={{ fontSize: 11.5, color: "#e5e5e5" }}>Notifications</strong>
            <button className="text-link" style={{ fontSize: 10.5 }} onClick={() => { setNotificationsRead(true); setNotificationsOpen(false); }}>Mark all read</button>
          </div>
          {data.activities.slice(0, 4).map((activity) => (
            <button key={activity.id} className="project-menu-item" style={{ alignItems: "flex-start" }} onClick={() => { setNotificationsOpen(false); navigate("activity"); }}>
              <Zap size={13} style={{ marginTop: 2 }} />
              <span><span style={{ display: "block", fontSize: 11, color: "#dcdcdc" }}>{activity.title}</span><span style={{ fontSize: 9.5, color: "#6f6f6f" }}>{relativeTime(activity.createdAt)}</span></span>
            </button>
          ))}
        </div>
      )}

      {toast && (
        <div className={classNames("toast", toast.tone === "error" && "toast-error")} role="status">
          {toast.tone === "success" ? <Check size={15} /> : <X size={15} />}
          <span>{toast.message}</span>
          <button className="toast-close" onClick={() => setToast(null)} aria-label="Dismiss"><X size={13} /></button>
        </div>
      )}
    </div>
  );
}
