import type { D1Database } from "@cloudflare/workers-types";
import { contactStatusForSuppression } from "@/lib/hygiene/bounces";
import type {
  Activity,
  ApiKey,
  Campaign,
  CampaignStatus,
  Contact,
  DailyMetric,
  DashboardData,
  DnsRecord,
  Domain,
  RelayConfig,
  RelayInput,
  RelayRoutingRule,
  Segment,
  SegmentRule,
  SendJob,
  SendLog,
  SendLogStatus,
  Suppression,
  SuppressionInput,
  Template,
  TeamMember,
  Workflow,
  WorkspaceSettings,
} from "@/lib/types";
import { maskSecret, storedSecret } from "@/lib/secrets";
import type {
  BounceEventInput,
  CampaignInput,
  ContactInput,
  DomainVerificationPatch,
  EmailEventInput,
  SegmentInput,
  SendJobInput,
  SendJobPatch,
  SendLogClaim,
  SendLogComplete,
  SettingsInput,
  WorkflowInput,
  WorkspaceStore,
} from "@/lib/storage/types";

type CampaignRow = { id: number; name: string; subject: string; status: string; audience: string; recipients: number; delivered: number; opens: number; clicks: number; content: string; description: string | null; from_name: string | null; reply_to: string | null; tracking: string | null; sent_at: string | null; created_at: string; updated_at: string };
type ContactRow = { id: number; email: string; first_name: string; last_name: string; status: string; segment: string; created_at: string; last_active_at: string };
type WorkflowRow = { id: number; name: string; description: string; trigger: string; status: string; steps: number; entered: number; completed: number; updated_at: string };
type TemplateRow = { id: number; name: string; category: string; subject: string; content: string; accent: string; updated_at: string };
type ActivityRow = { id: number; type: string; title: string; detail: string; created_at: string };
type MetricRow = { id: number; day: string; delivered: number; opens: number; clicks: number; contacts: number; unsubscribes: number };
type SettingsRow = { id: number; workspace_name: string; from_name: string; from_email: string; reply_to: string; timezone: string; domain: string; plan: string; monthly_limit: number; public_key: string | null; email_tracking: string; customer_language: string; default_relay_id: number | null; routing: string };
type SegmentRow = { id: number; name: string; description: string; type: string; rules: string; created_at: string };
type ApiKeyRow = { id: number; name: string; key: string; access: string; scope: string; last_used_at: string | null; expires_at: string | null; created_at: string };
type TeamMemberRow = { id: number; name: string; email: string; role: string; status: string; created_at: string };
type DomainRow = { id: number; domain: string; status: string; created_at: string; default_relay_id: number | null; dkim_selector: string | null; dns_records: string | null; provider_ref: string | null; last_verified_at: string | null };
type RelayRow = { id: number; name: string; provider: string; transport: string; endpoint: string; region: string | null; pool_name: string | null; auth_secret_ref: string; secret_ref: string | null; max_messages_per_second: number; enabled: number; created_at: string; updated_at: string };
type SuppressionRow = { id: number; email: string; reason: string; source: string; detail: string; expires_at: string | null; created_at: string };
type SendJobRow = { id: number; campaign_id: number; workspace_id: number; status: string; total: number; enqueued: number; sent: number; failed: number; suppressed: number; skipped: number; started_at: string | null; completed_at: string | null; created_at: string; updated_at: string };
type SendLogRow = { id: number; campaign_id: number; contact_id: number; job_id: number; email: string; relay_id: number | null; provider: string | null; message_id: string | null; status: string; error: string | null; created_at: string; updated_at: string };

const mapCampaign = (row: CampaignRow): Campaign => ({ id: row.id, name: row.name, subject: row.subject, status: row.status as CampaignStatus, audience: row.audience, recipients: row.recipients, delivered: row.delivered, opens: row.opens, clicks: row.clicks, content: row.content, description: row.description ?? "", fromName: row.from_name ?? null, replyTo: row.reply_to ?? null, tracking: (row.tracking ?? "project") as Campaign["tracking"], sentAt: row.sent_at, createdAt: row.created_at, updatedAt: row.updated_at });
const mapContact = (row: ContactRow): Contact => ({ id: row.id, email: row.email, firstName: row.first_name, lastName: row.last_name, status: row.status as Contact["status"], segment: row.segment, createdAt: row.created_at, lastActiveAt: row.last_active_at });
const mapWorkflow = (row: WorkflowRow): Workflow => ({ id: row.id, name: row.name, description: row.description, trigger: row.trigger, status: row.status as Workflow["status"], steps: row.steps, entered: row.entered, completed: row.completed, updatedAt: row.updated_at });
const mapTemplate = (row: TemplateRow): Template => ({ id: row.id, name: row.name, category: row.category, subject: row.subject, content: row.content, accent: row.accent as Template["accent"], updatedAt: row.updated_at });
const mapActivity = (row: ActivityRow): Activity => ({ id: row.id, type: row.type as Activity["type"], title: row.title, detail: row.detail, createdAt: row.created_at });
const parseRules = (raw: string): SegmentRule[] => {
  try {
    return JSON.parse(raw) as SegmentRule[];
  } catch {
    return [];
  }
};
const mapSegment = (row: SegmentRow): Segment => ({ id: row.id, name: row.name, description: row.description, type: row.type as Segment["type"], rules: parseRules(row.rules), createdAt: row.created_at });
const mapApiKey = (row: ApiKeyRow): ApiKey => ({ id: row.id, name: row.name, key: maskSecret(row.key), access: row.access, scope: row.scope, lastUsedAt: row.last_used_at, expiresAt: row.expires_at, createdAt: row.created_at });
const mapTeamMember = (row: TeamMemberRow): TeamMember => ({ id: row.id, name: row.name, email: row.email, role: row.role as TeamMember["role"], status: row.status as TeamMember["status"], createdAt: row.created_at });
const parseDnsRecords = (raw: string | null | undefined): DnsRecord[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as DnsRecord[]) : [];
  } catch {
    return [];
  }
};
const mapDomain = (row: DomainRow): Domain => ({ id: row.id, domain: row.domain, status: row.status as Domain["status"], createdAt: row.created_at, defaultRelayId: row.default_relay_id ?? null, dkimSelector: row.dkim_selector ?? null, dnsRecords: parseDnsRecords(row.dns_records), providerRef: row.provider_ref ?? null, lastVerifiedAt: row.last_verified_at ?? null });
const mapRelay = (row: RelayRow): RelayConfig => ({ id: row.id, name: row.name, provider: row.provider as RelayConfig["provider"], transport: row.transport as RelayConfig["transport"], endpoint: row.endpoint, region: row.region, poolName: row.pool_name, authSecretRef: row.auth_secret_ref, secretRef: row.secret_ref, maxMessagesPerSecond: row.max_messages_per_second, enabled: row.enabled === 1, createdAt: row.created_at, updatedAt: row.updated_at });
const mapSuppression = (row: SuppressionRow): Suppression => ({ id: row.id, email: row.email, reason: row.reason as Suppression["reason"], source: row.source, detail: row.detail, expiresAt: row.expires_at, createdAt: row.created_at });
const mapSendJob = (row: SendJobRow): SendJob => ({ id: row.id, campaignId: row.campaign_id, workspaceId: row.workspace_id, status: row.status as SendJob["status"], total: row.total, enqueued: row.enqueued, sent: row.sent, failed: row.failed, suppressed: row.suppressed, skipped: row.skipped, startedAt: row.started_at, completedAt: row.completed_at, createdAt: row.created_at, updatedAt: row.updated_at });
const mapSendLog = (row: SendLogRow): SendLog => ({ id: row.id, campaignId: row.campaign_id, contactId: row.contact_id, jobId: row.job_id, email: row.email, relayId: row.relay_id, provider: row.provider, messageId: row.message_id, status: row.status as SendLog["status"], error: row.error, createdAt: row.created_at, updatedAt: row.updated_at });
const parseRouting = (raw: string | null | undefined): RelayRoutingRule[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as RelayRoutingRule[]) : [];
  } catch {
    return [];
  }
};
const mapSettings = (row: SettingsRow): WorkspaceSettings => ({ id: row.id, workspaceName: row.workspace_name, fromName: row.from_name, fromEmail: row.from_email, replyTo: row.reply_to, timezone: row.timezone, domain: row.domain, plan: row.plan, monthlyLimit: row.monthly_limit, publicKey: row.public_key, emailTracking: row.email_tracking ?? "enabled", customerLanguage: row.customer_language ?? "English (US)", defaultRelayId: row.default_relay_id ?? null, routing: parseRouting(row.routing) });

const defaultSettings: SettingsRow = {
  id: 1,
  workspace_name: "DUMAH",
  from_name: "Dumah",
  from_email: "",
  reply_to: "",
  timezone: "America/New_York",
  domain: "",
  plan: "Scale",
  monthly_limit: 250000,
  public_key: null,
  email_tracking: "enabled",
  customer_language: "English (US)",
  default_relay_id: null,
  routing: "[]",
};

const randomHex = (bytes: number) => {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return Array.from(buffer, (byte) => byte.toString(16).padStart(2, "0")).join("");
};
const randomKey = (prefix: string) => `${prefix}_${randomHex(24)}`;

export class D1Store implements WorkspaceStore {
  constructor(private readonly database: D1Database) {}

  async ping() {
    await this.database.prepare("SELECT 1").first();
  }

  async getDashboardData(): Promise<DashboardData> {
    const [campaigns, contacts, workflows, templates, activities, metrics, settings, segments, apiKeys, teamMembers, domains, relays, suppressions] = await Promise.all([
      this.database.prepare("SELECT * FROM campaigns ORDER BY updated_at DESC").all<CampaignRow>(),
      this.database.prepare("SELECT * FROM contacts ORDER BY created_at DESC").all<ContactRow>(),
      this.database.prepare("SELECT * FROM workflows ORDER BY updated_at DESC").all<WorkflowRow>(),
      this.database.prepare("SELECT * FROM templates ORDER BY id").all<TemplateRow>(),
      this.database.prepare("SELECT * FROM activities ORDER BY created_at DESC LIMIT 8").all<ActivityRow>(),
      this.database.prepare("SELECT * FROM daily_metrics ORDER BY day").all<MetricRow>(),
      this.database.prepare("SELECT * FROM workspace_settings WHERE id = 1").first<SettingsRow>(),
      this.database.prepare("SELECT * FROM segments ORDER BY created_at DESC").all<SegmentRow>(),
      this.database.prepare("SELECT * FROM api_keys ORDER BY created_at ASC").all<ApiKeyRow>(),
      this.database.prepare("SELECT * FROM team_members ORDER BY created_at ASC").all<TeamMemberRow>(),
      this.database.prepare("SELECT * FROM domains ORDER BY created_at ASC").all<DomainRow>(),
      this.database.prepare("SELECT * FROM relays ORDER BY id ASC").all<RelayRow>(),
      this.database.prepare("SELECT * FROM suppressions ORDER BY created_at DESC LIMIT 500").all<SuppressionRow>(),
    ]);

    return {
      campaigns: campaigns.results.map(mapCampaign),
      contacts: contacts.results.map(mapContact),
      workflows: workflows.results.map(mapWorkflow),
      templates: templates.results.map(mapTemplate),
      activities: activities.results.map(mapActivity),
      metrics: metrics.results as DailyMetric[],
      settings: settings ? mapSettings(settings) : mapSettings(defaultSettings),
      segments: segments.results.map(mapSegment),
      apiKeys: apiKeys.results.map(mapApiKey),
      teamMembers: teamMembers.results.map(mapTeamMember),
      domains: domains.results.map(mapDomain),
      relays: relays.results.map(mapRelay),
      suppressions: suppressions.results.map(mapSuppression),
      suppressionCounts: {
        hardBounce: suppressions.results.filter((row) => row.reason === "hard_bounce").length,
        complaint: suppressions.results.filter((row) => row.reason === "complaint").length,
        sharmotaInvalid: suppressions.results.filter((row) => row.reason === "sharmota_invalid").length,
      },
    };
  }

  private async logActivity(type: string, title: string, detail: string) {
    await this.database.prepare("INSERT INTO activities (type, title, detail) VALUES (?, ?, ?)").bind(type, title, detail).run();
  }

  async createCampaign(input: CampaignInput) {
    const status = input.status ?? "draft";
    const count = await this.database.prepare("SELECT COUNT(*) AS count FROM contacts").first<{ count: number }>();
    const recipients = status === "draft" ? input.recipients ?? 0 : input.recipients ?? (count?.count ?? 0);
    const delivered = status === "sent" ? input.delivered ?? Math.floor(recipients * 0.99) : input.delivered ?? 0;
    const now = new Date().toISOString();
    const sentAt = status === "sent" ? now : status === "scheduled" ? new Date(Date.now() + 86400000).toISOString() : null;
    const row = await this.database.prepare("INSERT INTO campaigns (name, subject, status, audience, recipients, delivered, opens, clicks, content, description, from_name, reply_to, tracking, sent_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *")
      .bind(input.name, input.subject, status, input.audience ?? "All subscribers", recipients, delivered, input.content ?? "", input.description ?? "", input.fromName || null, input.replyTo || null, input.tracking ?? "project", sentAt, now, now)
      .first<CampaignRow>();
    if (!row) throw new Error("Unable to create campaign.");
    await this.logActivity("campaign", `${row.name} was ${status === "sent" ? "sent" : status === "scheduled" ? "scheduled" : "created"}`, status === "sent" ? `${delivered.toLocaleString()} emails delivered` : status === "scheduled" ? "Scheduled for tomorrow" : "Saved as a draft");
    return mapCampaign(row);
  }

  async updateCampaign(id: number, input: Partial<CampaignInput>) {
    const columns: Record<string, string> = { name: "name", subject: "subject", audience: "audience", content: "content", description: "description", fromName: "from_name", replyTo: "reply_to", tracking: "tracking", status: "status", recipients: "recipients", delivered: "delivered" };
    const entries = Object.entries(input).filter(([key, value]) => key in columns && value !== undefined).map(([key, value]) => [key, key === "fromName" || key === "replyTo" ? value || null : value]) as Array<[string, string | number | null]>;
    const now = new Date().toISOString();
    if (!entries.length) {
      return this.getCampaignById(id);
    }
    const assignments = entries.map(([key]) => `${columns[key]} = ?`).join(", ");
    const row = await this.database.prepare(`UPDATE campaigns SET ${assignments}, updated_at = ? WHERE id = ? RETURNING *`).bind(...entries.map(([, value]) => value), now, id).first<CampaignRow>();
    if (row && input.status === "sent") await this.database.prepare("UPDATE campaigns SET sent_at = ? WHERE id = ?").bind(now, id).run();
    return row ? mapCampaign(row) : null;
  }

  private async getCampaignById(id: number) {
    const row = await this.database.prepare("SELECT * FROM campaigns WHERE id = ?").bind(id).first<CampaignRow>();
    return row ? mapCampaign(row) : null;
  }

  async deleteCampaign(id: number) {
    const campaign = await this.getCampaignById(id);
    if (!campaign) return null;
    await this.database.prepare("DELETE FROM campaigns WHERE id = ?").bind(id).run();
    await this.logActivity("campaign", `${campaign.name} was deleted`, "Campaign removed from your project");
    return campaign;
  }

  async createContact(input: ContactInput) {
    const now = new Date().toISOString();
    const row = await this.database.prepare("INSERT INTO contacts (email, first_name, last_name, status, segment, created_at, last_active_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *")
      .bind(input.email, input.firstName, input.lastName ?? "", input.status ?? "subscribed", input.segment ?? "Newsletter", now, now)
      .first<ContactRow>();
    if (!row) throw new Error("Unable to add contact.");
    await this.logActivity("contact", `${row.first_name} ${row.last_name} subscribed`.trim(), `Added to ${row.segment}`);
    return mapContact(row);
  }

  async updateContact(id: number, input: Partial<ContactInput>) {
    const columns: Record<string, string> = { email: "email", firstName: "first_name", lastName: "last_name", status: "status", segment: "segment" };
    const entries = Object.entries(input).filter(([key, value]) => key in columns && value !== undefined) as Array<[string, string]>;
    if (!entries.length) {
      const row = await this.database.prepare("SELECT * FROM contacts WHERE id = ?").bind(id).first<ContactRow>();
      return row ? mapContact(row) : null;
    }
    const row = await this.database.prepare(`UPDATE contacts SET ${entries.map(([key]) => `${columns[key]} = ?`).join(", ")} WHERE id = ? RETURNING *`).bind(...entries.map(([, value]) => value), id).first<ContactRow>();
    return row ? mapContact(row) : null;
  }

  async deleteContact(id: number) {
    const row = await this.database.prepare("DELETE FROM contacts WHERE id = ? RETURNING *").bind(id).first<ContactRow>();
    return row ? mapContact(row) : null;
  }

  async createWorkflow(input: WorkflowInput) {
    const now = new Date().toISOString();
    const row = await this.database.prepare("INSERT INTO workflows (name, description, trigger, status, steps, entered, completed, updated_at) VALUES (?, ?, ?, ?, 1, 0, 0, ?) RETURNING *")
      .bind(input.name, input.description, input.trigger ?? "event.user.signed_up", input.status ?? "draft", now)
      .first<WorkflowRow>();
    if (!row) throw new Error("Unable to create workflow.");
    await this.logActivity("workflow", `${row.name} was created`, `Trigger: ${row.trigger}`);
    return mapWorkflow(row);
  }

  async updateWorkflow(id: number, input: Partial<WorkflowInput>) {
    const columns: Record<string, string> = { name: "name", description: "description", trigger: "trigger", status: "status" };
    const entries = Object.entries(input).filter(([key, value]) => key in columns && value !== undefined) as Array<[string, string]>;
    const now = new Date().toISOString();
    const assignments = entries.length ? `${entries.map(([key]) => `${columns[key]} = ?`).join(", ")}, ` : "";
    const binds = entries.map(([, value]) => value);
    const row = await this.database.prepare(`UPDATE workflows SET ${assignments}updated_at = ? WHERE id = ? RETURNING *`).bind(...binds, now, id).first<WorkflowRow>();
    if (row && input.status) await this.logActivity("workflow", `${row.name} was ${input.status}`, `${row.entered.toLocaleString()} contacts entered this workflow`);
    return row ? mapWorkflow(row) : null;
  }

  async deleteWorkflow(id: number) {
    const row = await this.database.prepare("DELETE FROM workflows WHERE id = ? RETURNING *").bind(id).first<WorkflowRow>();
    return row ? mapWorkflow(row) : null;
  }

  async updateSettings(input: SettingsInput) {
    const columns: Record<string, string> = { workspaceName: "workspace_name", fromName: "from_name", fromEmail: "from_email", replyTo: "reply_to", timezone: "timezone", domain: "domain", publicKey: "public_key", emailTracking: "email_tracking", customerLanguage: "customer_language", defaultRelayId: "default_relay_id" };
    const entries = Object.entries(input).filter(([key, value]) => key in columns && value !== undefined) as Array<[string, string | number | null]>;
    if (input.routing !== undefined) entries.push(["routing", JSON.stringify(input.routing)]);
    if (!entries.length) {
      const row = await this.database.prepare("SELECT * FROM workspace_settings WHERE id = 1").first<SettingsRow>();
      return row ? mapSettings(row) : mapSettings(defaultSettings);
    }
    const row = await this.database.prepare(`UPDATE workspace_settings SET ${entries.map(([key]) => `${columns[key]} = ?`).join(", ")} WHERE id = 1 RETURNING *`).bind(...entries.map(([, value]) => value)).first<SettingsRow>();
    return row ? mapSettings(row) : null;
  }

  async createSegment(input: SegmentInput) {
    const rules = JSON.stringify(input.rules ?? []);
    const row = await this.database.prepare("INSERT INTO segments (name, description, type, rules) VALUES (?, ?, ?, ?) RETURNING *")
      .bind(input.name, input.description ?? "", input.type ?? "rules", rules)
      .first<SegmentRow>();
    if (!row) throw new Error("Unable to create segment.");
    await this.logActivity("contact", `Segment “${row.name}” was created`, `${(input.rules ?? []).length} rule(s) · ${input.type ?? "rules"} based`);
    return mapSegment(row);
  }

  async deleteSegment(id: number) {
    const row = await this.database.prepare("DELETE FROM segments WHERE id = ? RETURNING *").bind(id).first<SegmentRow>();
    return row ? mapSegment(row) : null;
  }

  async createApiKey(name: string) {
    const key = randomKey("sk");
    const row = await this.database.prepare("INSERT INTO api_keys (name, key) VALUES (?, ?) RETURNING *").bind(name, await storedSecret(key)).first<ApiKeyRow>();
    if (!row) throw new Error("Unable to create API key.");
    return { key, apiKey: mapApiKey(row) };
  }

  async revokeApiKey(id: number) {
    const row = await this.database.prepare("DELETE FROM api_keys WHERE id = ? RETURNING id").bind(id).first<{ id: number }>();
    return !!row;
  }

  async rollPublicKey() {
    const next = randomKey("pk");
    const row = await this.database.prepare("UPDATE workspace_settings SET public_key = ? WHERE id = 1 RETURNING public_key").bind(next).first<{ public_key: string | null }>();
    return row?.public_key ?? next;
  }

  async inviteTeamMember(email: string, role: TeamMember["role"]) {
    const local = email.split("@")[0].replace(/[._-]+/g, " ").trim();
    const name = local.replace(/\b\w/g, (char) => char.toUpperCase()) || email;
    const row = await this.database.prepare("INSERT INTO team_members (name, email, role, status) VALUES (?, ?, ?, 'invited') RETURNING *")
      .bind(name, email.toLowerCase(), role)
      .first<TeamMemberRow>();
    if (!row) throw new Error("Unable to invite member.");
    return mapTeamMember(row);
  }

  async updateTeamMemberRole(id: number, role: TeamMember["role"]) {
    const row = await this.database.prepare("UPDATE team_members SET role = ? WHERE id = ? RETURNING *").bind(role, id).first<TeamMemberRow>();
    return row ? mapTeamMember(row) : null;
  }

  async removeTeamMember(id: number) {
    const target = await this.database.prepare("SELECT role FROM team_members WHERE id = ?").bind(id).first<{ role: string }>();
    if (!target || target.role === "Owner") return false;
    await this.database.prepare("DELETE FROM team_members WHERE id = ?").bind(id).run();
    return true;
  }

  async createDomain(domain: string) {
    const row = await this.database.prepare("INSERT INTO domains (domain, status) VALUES (?, 'pending') RETURNING *").bind(domain.toLowerCase()).first<DomainRow>();
    if (!row) throw new Error("Unable to add domain.");
    await this.logActivity("domain", `${row.domain} was added`, "Awaiting DNS verification");
    return mapDomain(row);
  }

  async getDomain(id: number): Promise<Domain | null> {
    const row = await this.database.prepare("SELECT * FROM domains WHERE id = ?").bind(id).first<DomainRow>();
    return row ? mapDomain(row) : null;
  }

  async updateDomainVerification(id: number, patch: DomainVerificationPatch): Promise<Domain | null> {
    const sets: string[] = [];
    const values: Array<string | null> = [];
    if (patch.status !== undefined) { sets.push("status = ?"); values.push(patch.status); }
    if (patch.dnsRecords !== undefined) { sets.push("dns_records = ?"); values.push(JSON.stringify(patch.dnsRecords)); }
    if (patch.providerRef !== undefined) { sets.push("provider_ref = ?"); values.push(patch.providerRef); }
    if (patch.lastVerifiedAt !== undefined) { sets.push("last_verified_at = ?"); values.push(patch.lastVerifiedAt); }
    if (patch.dkimSelector !== undefined) { sets.push("dkim_selector = ?"); values.push(patch.dkimSelector); }
    if (sets.length === 0) return this.getDomain(id);
    const row = await this.database.prepare(`UPDATE domains SET ${sets.join(", ")} WHERE id = ? RETURNING *`).bind(...values, id).first<DomainRow>();
    return row ? mapDomain(row) : null;
  }

  async deleteDomain(id: number) {
    const row = await this.database.prepare("DELETE FROM domains WHERE id = ? RETURNING id").bind(id).first<{ id: number }>();
    return !!row;
  }

  // --- Relays ---
  async listRelays(): Promise<RelayConfig[]> {
    const { results } = await this.database.prepare("SELECT * FROM relays ORDER BY id ASC").all<RelayRow>();
    return results.map(mapRelay);
  }

  async createRelay(input: RelayInput): Promise<RelayConfig> {
    const row = await this.database
      .prepare(
        `INSERT INTO relays (name, provider, transport, endpoint, region, pool_name, auth_secret_ref, secret_ref, max_messages_per_second, enabled)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      )
      .bind(
        input.name,
        input.provider,
        input.transport,
        input.endpoint,
        input.region,
        input.poolName,
        input.authSecretRef,
        input.secretRef,
        input.maxMessagesPerSecond,
        input.enabled ? 1 : 0,
      )
      .first<RelayRow>();
    if (!row) throw new Error("Unable to create relay.");
    return mapRelay(row);
  }

  async updateRelay(id: number, input: Partial<RelayInput>): Promise<RelayConfig | null> {
    const columns: Record<string, string> = {
      name: "name",
      provider: "provider",
      transport: "transport",
      endpoint: "endpoint",
      region: "region",
      poolName: "pool_name",
      authSecretRef: "auth_secret_ref",
      secretRef: "secret_ref",
      maxMessagesPerSecond: "max_messages_per_second",
    };
    const entries = Object.entries(input).filter(([key, value]) => key in columns && value !== undefined) as Array<[string, string | number]>;
    const assignments = entries.map(([key]) => `${columns[key]} = ?`);
    const values: Array<string | number> = entries.map(([, value]) => value);
    if (input.enabled !== undefined) {
      assignments.push("enabled = ?");
      values.push(input.enabled ? 1 : 0);
    }
    if (assignments.length === 0) {
      const row = await this.database.prepare("SELECT * FROM relays WHERE id = ?").bind(id).first<RelayRow>();
      return row ? mapRelay(row) : null;
    }
    const row = await this.database
      .prepare(`UPDATE relays SET ${assignments.join(", ")}, updated_at = datetime('now') WHERE id = ? RETURNING *`)
      .bind(...values, id)
      .first<RelayRow>();
    return row ? mapRelay(row) : null;
  }

  async deleteRelay(id: number): Promise<boolean> {
    const row = await this.database.prepare("DELETE FROM relays WHERE id = ? RETURNING id").bind(id).first<{ id: number }>();
    return !!row;
  }

  // --- Suppressions ---
  async listSuppressions(): Promise<Suppression[]> {
    const { results } = await this.database.prepare("SELECT * FROM suppressions ORDER BY created_at DESC").all<SuppressionRow>();
    return results.map(mapSuppression);
  }

  async suppress(input: SuppressionInput): Promise<boolean> {
    const email = input.email.toLowerCase();
    // SQLite compares text, so keep one format: "YYYY-MM-DD HH:MM:SS" like datetime('now').
    const expires = input.expiresAt ? new Date(input.expiresAt).toISOString().slice(0, 19).split("T").join(" ") : null;
    // A permanent suppression is never overwritten. A temporary or lapsed one is replaced.
    const row = await this.database
      .prepare(
        `INSERT INTO suppressions (email, reason, source, detail, expires_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET reason = excluded.reason, source = excluded.source, detail = excluded.detail, expires_at = excluded.expires_at
         WHERE suppressions.expires_at IS NOT NULL
         RETURNING id`,
      )
      .bind(email, input.reason, input.source, input.detail, expires)
      .first<{ id: number }>();

    const status = contactStatusForSuppression(input.reason, expires !== null);
    if (status) {
      await this.database.prepare("UPDATE contacts SET status = ? WHERE lower(email) = ? AND status IN ('subscribed', 'pending')").bind(status, email).run();
    }
    return !!row;
  }

  async unsuppress(email: string): Promise<boolean> {
    const row = await this.database.prepare("DELETE FROM suppressions WHERE email = ? RETURNING id").bind(email.toLowerCase()).first<{ id: number }>();
    return !!row;
  }

  async filterSuppressed(emails: string[]): Promise<string[]> {
    if (emails.length === 0) return [];
    const lower = emails.map((email) => email.toLowerCase());
    const placeholders = lower.map(() => "?").join(",");
    const { results } = await this.database
      .prepare(
        `SELECT email FROM suppressions
         WHERE email IN (${placeholders}) AND (expires_at IS NULL OR expires_at > datetime('now'))`,
      )
      .bind(...lower)
      .all<{ email: string }>();
    return results.map((row) => row.email);
  }

  // --- Send jobs ---
  async createSendJob(input: SendJobInput): Promise<SendJob> {
    const row = await this.database
      .prepare("INSERT INTO send_jobs (campaign_id, workspace_id, total, status) VALUES (?, ?, ?, 'queued') RETURNING *")
      .bind(input.campaignId, input.workspaceId, input.total)
      .first<SendJobRow>();
    if (!row) throw new Error("Unable to create send job.");
    return mapSendJob(row);
  }

  async updateSendJob(id: number, patch: SendJobPatch): Promise<SendJob | null> {
    const columns: Record<string, string> = {
      status: "status",
      enqueued: "enqueued",
      sent: "sent",
      failed: "failed",
      suppressed: "suppressed",
      skipped: "skipped",
      startedAt: "started_at",
      completedAt: "completed_at",
    };
    const entries = Object.entries(patch).filter(([key, value]) => key in columns && value !== undefined) as Array<[string, string | number]>;
    if (entries.length === 0) return this.getSendJob(id);
    const row = await this.database
      .prepare(`UPDATE send_jobs SET ${entries.map(([key]) => `${columns[key]} = ?`).join(", ")}, updated_at = datetime('now') WHERE id = ? RETURNING *`)
      .bind(...entries.map(([, value]) => value), id)
      .first<SendJobRow>();
    return row ? mapSendJob(row) : null;
  }

  async incrementSendJob(id: number, delta: { sent: number; failed: number; suppressed: number; skipped: number }): Promise<SendJob | null> {
    const row = await this.database
      .prepare("UPDATE send_jobs SET sent = sent + ?, failed = failed + ?, suppressed = suppressed + ?, skipped = skipped + ?, updated_at = datetime('now') WHERE id = ? RETURNING *")
      .bind(delta.sent, delta.failed, delta.suppressed, delta.skipped, id)
      .first<SendJobRow>();
    return row ? mapSendJob(row) : null;
  }

  async getSendJob(id: number): Promise<SendJob | null> {
    const row = await this.database.prepare("SELECT * FROM send_jobs WHERE id = ?").bind(id).first<SendJobRow>();
    return row ? mapSendJob(row) : null;
  }

  async getLatestSendJobForCampaign(campaignId: number): Promise<SendJob | null> {
    const row = await this.database
      .prepare("SELECT * FROM send_jobs WHERE campaign_id = ? ORDER BY id DESC LIMIT 1")
      .bind(campaignId)
      .first<SendJobRow>();
    return row ? mapSendJob(row) : null;
  }

  // --- Send log ---
  async claimSendLog(input: SendLogClaim): Promise<boolean> {
    const row = await this.database
      .prepare(
        `INSERT OR IGNORE INTO send_log (campaign_id, contact_id, job_id, email, status)
         VALUES (?, ?, ?, ?, 'pending') RETURNING id`,
      )
      .bind(input.campaignId, input.contactId, input.jobId, input.email)
      .first<{ id: number }>();
    return !!row;
  }

  async getSendLog(campaignId: number, contactId: number, jobId: number): Promise<SendLog | null> {
    const row = await this.database
      .prepare("SELECT * FROM send_log WHERE campaign_id = ? AND contact_id = ? AND job_id = ?")
      .bind(campaignId, contactId, jobId)
      .first<SendLogRow>();
    return row ? mapSendLog(row) : null;
  }

  async completeSendLog(input: SendLogComplete): Promise<void> {
    await this.database
      .prepare(
        `UPDATE send_log
         SET status = ?, message_id = ?, relay_id = ?, provider = ?, error = ?, updated_at = datetime('now')
         WHERE campaign_id = ? AND contact_id = ? AND job_id = ?`,
      )
      .bind(
        input.status,
        input.messageId ?? null,
        input.relayId ?? null,
        input.provider ?? null,
        input.error ? input.error.slice(0, 1000) : null,
        input.campaignId,
        input.contactId,
        input.jobId,
      )
      .run();
  }

  async insertSendLog(input: SendLogComplete): Promise<void> {
    await this.database
      .prepare(
        `INSERT OR IGNORE INTO send_log (campaign_id, contact_id, job_id, email, status, error, message_id, relay_id, provider)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        input.campaignId,
        input.contactId,
        input.jobId,
        input.email,
        input.status,
        input.error ? input.error.slice(0, 1000) : null,
        input.messageId ?? null,
        input.relayId ?? null,
        input.provider ?? null,
      )
      .run();
  }

  async countSendLogByStatus(jobId: number): Promise<Record<SendLogStatus, number>> {
    const { results } = await this.database
      .prepare("SELECT status, COUNT(*) AS n FROM send_log WHERE job_id = ? GROUP BY status")
      .bind(jobId)
      .all<{ status: string; n: number }>();
    const counts: Record<SendLogStatus, number> = { pending: 0, sent: 0, failed: 0, suppressed: 0, skipped: 0 };
    for (const row of results) {
      counts[row.status as SendLogStatus] = Number(row.n);
    }
    return counts;
  }

  // --- Targeted reads ---
  async getCampaign(id: number): Promise<Campaign | null> {
    const row = await this.database.prepare("SELECT * FROM campaigns WHERE id = ?").bind(id).first<CampaignRow>();
    return row ? mapCampaign(row) : null;
  }

  async getContact(id: number): Promise<Contact | null> {
    const row = await this.database.prepare("SELECT * FROM contacts WHERE id = ?").bind(id).first<ContactRow>();
    return row ? mapContact(row) : null;
  }

  async getSettings(): Promise<WorkspaceSettings> {
    const row = await this.database.prepare("SELECT * FROM workspace_settings WHERE id = 1").first<SettingsRow>();
    return mapSettings(row ?? defaultSettings);
  }

  async getVerifiedDomain(): Promise<Domain | null> {
    const row = await this.database.prepare("SELECT * FROM domains WHERE status = 'verified' ORDER BY id ASC LIMIT 1").first<DomainRow>();
    return row ? mapDomain(row) : null;
  }

  // --- Delivery events ---
  async recordBounceEvent(input: BounceEventInput): Promise<void> {
    await this.database
      .prepare(
        `INSERT INTO bounce_events (provider, message_id, email, event_type, bounce_type, bounce_subtype, smtp_code, smtp_response, raw)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        input.provider,
        input.messageId ?? null,
        input.email.toLowerCase(),
        input.eventType,
        input.bounceType ?? null,
        input.bounceSubtype ?? null,
        input.smtpCode ?? null,
        input.smtpResponse ? input.smtpResponse.slice(0, 1000) : null,
        input.raw ? input.raw.slice(0, 4000) : null,
      )
      .run();
  }

  async recordSoftBounce(email: string, windowDays: number): Promise<number> {
    const row = await this.database
      .prepare(
        `UPDATE contacts
         SET soft_bounce_count = CASE WHEN last_soft_bounce_at IS NOT NULL AND last_soft_bounce_at > datetime('now', ?) THEN soft_bounce_count + 1 ELSE 1 END,
             last_soft_bounce_at = datetime('now')
         WHERE lower(email) = ? RETURNING soft_bounce_count`,
      )
      .bind(`-${Math.floor(windowDays)} days`, email.toLowerCase())
      .first<{ soft_bounce_count: number }>();
    return row?.soft_bounce_count ?? 0;
  }

  async resetSoftBounce(email: string): Promise<void> {
    await this.database
      .prepare("UPDATE contacts SET soft_bounce_count = 0, last_soft_bounce_at = NULL WHERE lower(email) = ? AND soft_bounce_count > 0")
      .bind(email.toLowerCase())
      .run();
  }

  async recordEmailEvent(input: EmailEventInput): Promise<boolean> {
    const prior = await this.database
      .prepare("SELECT 1 AS found FROM email_events WHERE campaign_id = ? AND contact_id = ? AND event_type = ? LIMIT 1")
      .bind(input.campaignId, input.contactId, input.eventType)
      .first<{ found: number }>();
    await this.database
      .prepare("INSERT INTO email_events (event_type, campaign_id, contact_id, message_id, url, user_agent) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(input.eventType, input.campaignId, input.contactId, input.messageId ?? null, input.url ?? null, input.userAgent ? input.userAgent.slice(0, 200) : null)
      .run();
    if (!prior) {
      const column = input.eventType === "open" ? "opens" : "clicks";
      await this.database.prepare(`UPDATE campaigns SET ${column} = ${column} + 1 WHERE id = ?`).bind(input.campaignId).run();
    }
    return !prior;
  }

  async purgeOldSendLogs(days: number): Promise<number> {
    const result = await this.database.prepare("DELETE FROM send_log WHERE created_at < datetime('now', ?)").bind(`-${Math.floor(days)} days`).run();
    return result.meta.changes ?? 0;
  }

  async resetProjectData() {
    await this.database.batch([
      this.database.prepare("DELETE FROM campaigns"),
      this.database.prepare("DELETE FROM contacts"),
      this.database.prepare("DELETE FROM workflows"),
      this.database.prepare("DELETE FROM templates"),
      this.database.prepare("DELETE FROM segments"),
      this.database.prepare("DELETE FROM activities"),
      this.database.prepare("DELETE FROM daily_metrics"),
      this.database.prepare("DELETE FROM send_log"),
      this.database.prepare("DELETE FROM send_jobs"),
      this.database.prepare("DELETE FROM bounce_events"),
      this.database.prepare("DELETE FROM suppressions"),
    ]);
  }

  async deleteProject() {
    await this.resetProjectData();
    const next = randomKey("pk");
    await this.database.batch([
      this.database.prepare("DELETE FROM relays"),
      this.database.prepare("DELETE FROM domains"),
      this.database.prepare("DELETE FROM api_keys"),
      this.database.prepare("DELETE FROM team_members WHERE role != 'Owner'"),
      this.database.prepare("UPDATE workspace_settings SET workspace_name = 'DUMAH', from_name = 'Dumah', from_email = '', reply_to = '', domain = '', plan = 'Scale', monthly_limit = 250000, public_key = ? WHERE id = 1").bind(next),
    ]);
  }
}
