import { randomBytes } from "crypto";
import { db } from "@/db";
import { ensureSeed } from "@/db/seed";
import {
  activities,
  apiKeys,
  bounceEvents,
  campaigns,
  emailEvents,
  contacts,
  dailyMetrics,
  domains,
  relays,
  segments,
  sendJobs,
  sendLog,
  suppressions,
  teamMembers,
  templates,
  workflows,
  workspaceSettings,
} from "@/db/schema";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import type {
  Campaign,
  Contact,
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
  TeamMember,
  Workflow,
  WorkspaceSettings,
} from "@/lib/types";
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
import { contactStatusForSuppression } from "@/lib/hygiene/bounces";
import { maskSecret, storedSecret } from "@/lib/secrets";

const serialize = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const randomKey = (prefix: string) => `${prefix}_${randomBytes(24).toString("hex")}`;
const parseRules = (raw: string): SegmentRule[] => {
  try {
    return JSON.parse(raw) as SegmentRule[];
  } catch {
    return [];
  }
};
const parseDnsRecords = (raw: string | null | undefined): DnsRecord[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as DnsRecord[]) : [];
  } catch {
    return [];
  }
};

const mapDomainRow = (row: typeof domains.$inferSelect): Domain => ({ ...serialize(row), dnsRecords: parseDnsRecords(row.dnsRecords) }) as unknown as Domain;

const parseRouting = (raw: string | null | undefined): RelayRoutingRule[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as RelayRoutingRule[]) : [];
  } catch {
    return [];
  }
};

const mapSettingsRow = (row: typeof workspaceSettings.$inferSelect): WorkspaceSettings => ({
  ...serialize(row),
  routing: parseRouting(row.routing),
});

const mapSegment = (row: typeof segments.$inferSelect): Segment => ({
  id: row.id,
  name: row.name,
  description: row.description,
  type: row.type as Segment["type"],
  rules: parseRules(row.rules),
  createdAt: row.createdAt.toISOString(),
});

export class PostgresStore implements WorkspaceStore {
  async ping() {
    await db.execute(sql`select 1`);
  }

  async getDashboardData(): Promise<DashboardData> {
    await ensureSeed();
    const [campaignRows, contactRows, workflowRows, templateRows, activityRows, metricRows, settingsRows, segmentRows, keyRows, memberRows, domainRows, relayRows, suppressionRows] =
      await Promise.all([
        db.select().from(campaigns).orderBy(desc(campaigns.updatedAt)),
        db.select().from(contacts).orderBy(desc(contacts.createdAt)),
        db.select().from(workflows).orderBy(desc(workflows.updatedAt)),
        db.select().from(templates).orderBy(templates.id),
        db.select().from(activities).orderBy(desc(activities.createdAt)).limit(8),
        db.select().from(dailyMetrics).orderBy(dailyMetrics.day),
        db.select().from(workspaceSettings).where(eq(workspaceSettings.id, 1)).limit(1),
        db.select().from(segments).orderBy(desc(segments.createdAt)),
        db.select().from(apiKeys).orderBy(apiKeys.createdAt),
        db.select().from(teamMembers).orderBy(teamMembers.createdAt),
        db.select().from(domains).orderBy(domains.createdAt),
        db.select().from(relays).orderBy(relays.id),
        db.select().from(suppressions).orderBy(desc(suppressions.createdAt)).limit(500),
      ]);

    return serialize({
      campaigns: campaignRows,
      contacts: contactRows,
      workflows: workflowRows,
      templates: templateRows,
      activities: activityRows,
      metrics: metricRows,
      settings: settingsRows[0] ? mapSettingsRow(settingsRows[0]) : null,
      segments: segmentRows.map(mapSegment),
      apiKeys: keyRows.map((row) => ({ ...row, key: maskSecret(row.key) })),
      teamMembers: memberRows,
      domains: domainRows.map(mapDomainRow),
      relays: relayRows,
      suppressions: suppressionRows,
      suppressionCounts: {
        hardBounce: suppressionRows.filter((row) => row.reason === "hard_bounce").length,
        complaint: suppressionRows.filter((row) => row.reason === "complaint").length,
        sharmotaInvalid: suppressionRows.filter((row) => row.reason === "sharmota_invalid").length,
      },
    }) as unknown as DashboardData;
  }

  async createCampaign(input: CampaignInput) {
    const status = input.status ?? "draft";
    const allContacts = await db.select({ id: contacts.id }).from(contacts);
    const recipients = status === "draft" ? input.recipients ?? 0 : input.recipients ?? allContacts.length;
    const sent = status === "sent";
    const [campaign] = await db.insert(campaigns).values({
      name: input.name,
      subject: input.subject,
      audience: input.audience ?? "All subscribers",
      content: input.content ?? "",
      description: input.description ?? "",
      fromName: input.fromName || null,
      replyTo: input.replyTo || null,
      tracking: input.tracking ?? "project",
      status,
      recipients,
      delivered: sent ? input.delivered ?? Math.floor(recipients * 0.99) : input.delivered ?? 0,
      sentAt: sent ? new Date() : status === "scheduled" ? new Date(Date.now() + 86400000) : null,
    }).returning();
    await db.insert(activities).values({
      type: "campaign",
      title: `${campaign.name} was ${status === "sent" ? "sent" : status === "scheduled" ? "scheduled" : "created"}`,
      detail: sent ? `${campaign.delivered.toLocaleString()} emails delivered` : status === "scheduled" ? "Scheduled for tomorrow" : "Saved as a draft",
    });
    return serialize(campaign) as unknown as Campaign;
  }

  async updateCampaign(id: number, input: Partial<CampaignInput>) {
    const updates: Partial<typeof campaigns.$inferInsert> = { updatedAt: new Date() };
    if (input.name !== undefined) updates.name = input.name;
    if (input.subject !== undefined) updates.subject = input.subject;
    if (input.audience !== undefined) updates.audience = input.audience;
    if (input.content !== undefined) updates.content = input.content;
    if (input.description !== undefined) updates.description = input.description;
    if (input.fromName !== undefined) updates.fromName = input.fromName || null;
    if (input.replyTo !== undefined) updates.replyTo = input.replyTo || null;
    if (input.tracking !== undefined) updates.tracking = input.tracking;
    if (input.status !== undefined) {
      updates.status = input.status;
      if (input.status === "sent" && input.delivered === undefined) updates.sentAt = new Date();
    }
    if (input.recipients !== undefined) updates.recipients = Math.max(0, input.recipients);
    if (input.delivered !== undefined) updates.delivered = Math.max(0, input.delivered);
    const [campaign] = await db.update(campaigns).set(updates).where(eq(campaigns.id, id)).returning();
    return campaign ? (serialize(campaign) as unknown as Campaign) : null;
  }

  async deleteCampaign(id: number) {
    const [campaign] = await db.delete(campaigns).where(eq(campaigns.id, id)).returning();
    if (campaign) {
      await db.insert(activities).values({ type: "campaign", title: `${campaign.name} was deleted`, detail: "Campaign removed from your project" });
    }
    return campaign ? (serialize(campaign) as unknown as Campaign) : null;
  }

  async createContact(input: ContactInput) {
    const [contact] = await db.insert(contacts).values({
      email: input.email,
      firstName: input.firstName,
      lastName: input.lastName ?? "",
      segment: input.segment ?? "Newsletter",
      status: input.status ?? "subscribed",
    }).returning();
    await db.insert(activities).values({ type: "contact", title: `${contact.firstName} ${contact.lastName} subscribed`.trim(), detail: `Added to ${contact.segment}` });
    return serialize(contact) as unknown as Contact;
  }

  async updateContact(id: number, input: Partial<ContactInput>) {
    const updates: Partial<typeof contacts.$inferInsert> = {};
    if (input.status !== undefined) updates.status = input.status;
    if (input.firstName !== undefined) updates.firstName = input.firstName;
    if (input.lastName !== undefined) updates.lastName = input.lastName;
    if (input.segment !== undefined) updates.segment = input.segment;
    const [contact] = await db.update(contacts).set(updates).where(eq(contacts.id, id)).returning();
    return contact ? (serialize(contact) as unknown as Contact) : null;
  }

  async deleteContact(id: number) {
    const [contact] = await db.delete(contacts).where(eq(contacts.id, id)).returning();
    return contact ? (serialize(contact) as unknown as Contact) : null;
  }

  async createWorkflow(input: WorkflowInput) {
    const [workflow] = await db.insert(workflows).values({
      name: input.name,
      description: input.description,
      trigger: input.trigger ?? "event.user.signed_up",
      status: input.status ?? "draft",
      steps: 1,
    }).returning();
    await db.insert(activities).values({ type: "workflow", title: `${workflow.name} was created`, detail: `Trigger: ${workflow.trigger}` });
    return serialize(workflow) as unknown as Workflow;
  }

  async updateWorkflow(id: number, input: Partial<WorkflowInput>) {
    const updates: Partial<typeof workflows.$inferInsert> = { updatedAt: new Date() };
    if (input.name !== undefined) updates.name = input.name;
    if (input.description !== undefined) updates.description = input.description;
    if (input.trigger !== undefined) updates.trigger = input.trigger;
    if (input.status !== undefined) updates.status = input.status;

    const [workflow] = await db.update(workflows).set(updates).where(eq(workflows.id, id)).returning();
    if (workflow && input.status) {
      await db.insert(activities).values({ type: "workflow", title: `${workflow.name} was ${input.status}`, detail: `${workflow.entered.toLocaleString()} contacts entered this workflow` });
    }
    return workflow ? (serialize(workflow) as unknown as Workflow) : null;
  }

  async deleteWorkflow(id: number) {
    const [workflow] = await db.delete(workflows).where(eq(workflows.id, id)).returning();
    return workflow ? (serialize(workflow) as unknown as Workflow) : null;
  }

  async updateSettings(input: SettingsInput) {
    const updates: Partial<typeof workspaceSettings.$inferInsert> = {};
    for (const key of ["workspaceName", "fromName", "fromEmail", "replyTo", "timezone", "domain", "publicKey", "emailTracking", "customerLanguage"] as const) {
      if (input[key] !== undefined) updates[key] = input[key];
    }
    if (input.defaultRelayId !== undefined) updates.defaultRelayId = input.defaultRelayId;
    if (input.routing !== undefined) updates.routing = JSON.stringify(input.routing);
    const [settings] = await db.update(workspaceSettings).set(updates).where(eq(workspaceSettings.id, 1)).returning();
    return settings ? mapSettingsRow(settings) : null;
  }

  async createSegment(input: SegmentInput) {
    const [row] = await db.insert(segments).values({
      name: input.name,
      description: input.description ?? "",
      type: input.type ?? "rules",
      rules: JSON.stringify(input.rules ?? []),
    }).returning();
    await db.insert(activities).values({ type: "contact", title: `Segment “${row.name}” was created`, detail: `${(input.rules ?? []).length} rule(s) · ${input.type ?? "rules"} based` });
    return serialize(mapSegment(row));
  }

  async deleteSegment(id: number) {
    const [row] = await db.delete(segments).where(eq(segments.id, id)).returning();
    return row ? mapSegment(row) : null;
  }

  async createApiKey(name: string) {
    const key = randomKey("sk");
    const [row] = await db.insert(apiKeys).values({ name, key: await storedSecret(key) }).returning();
    return { key, apiKey: serialize({ ...row, key: maskSecret(row.key) }) as unknown as import("@/lib/types").ApiKey };
  }

  async revokeApiKey(id: number) {
    const [row] = await db.delete(apiKeys).where(eq(apiKeys.id, id)).returning();
    return !!row;
  }

  async rollPublicKey() {
    const next = randomKey("pk");
    const [row] = await db.update(workspaceSettings).set({ publicKey: next }).where(eq(workspaceSettings.id, 1)).returning();
    return row?.publicKey ?? next;
  }

  async inviteTeamMember(email: string, role: TeamMember["role"]) {
    const local = email.split("@")[0].replace(/[._-]+/g, " ").trim();
    const name = local.replace(/\b\w/g, (char) => char.toUpperCase()) || email;
    const [member] = await db.insert(teamMembers).values({ name, email: email.toLowerCase(), role, status: "invited" }).returning();
    return serialize(member) as unknown as TeamMember;
  }

  async updateTeamMemberRole(id: number, role: TeamMember["role"]) {
    const [member] = await db.update(teamMembers).set({ role }).where(eq(teamMembers.id, id)).returning();
    return member ? (serialize(member) as unknown as TeamMember) : null;
  }

  async removeTeamMember(id: number) {
    const [target] = await db.select().from(teamMembers).where(eq(teamMembers.id, id)).limit(1);
    if (!target || target.role === "Owner") return false;
    await db.delete(teamMembers).where(eq(teamMembers.id, id));
    return true;
  }

  async createDomain(domain: string) {
    const [row] = await db.insert(domains).values({ domain: domain.toLowerCase(), status: "pending" }).returning();
    await db.insert(activities).values({ type: "domain", title: `${row.domain} was added`, detail: "Awaiting DNS verification" });
    return mapDomainRow(row);
  }

  async getDomain(id: number): Promise<Domain | null> {
    const [row] = await db.select().from(domains).where(eq(domains.id, id)).limit(1);
    return row ? mapDomainRow(row) : null;
  }

  async updateDomainVerification(id: number, patch: DomainVerificationPatch): Promise<Domain | null> {
    const updates: Partial<typeof domains.$inferInsert> = {};
    if (patch.status !== undefined) updates.status = patch.status;
    if (patch.dnsRecords !== undefined) updates.dnsRecords = JSON.stringify(patch.dnsRecords);
    if (patch.providerRef !== undefined) updates.providerRef = patch.providerRef;
    if (patch.lastVerifiedAt !== undefined) updates.lastVerifiedAt = patch.lastVerifiedAt ? new Date(patch.lastVerifiedAt) : null;
    if (patch.dkimSelector !== undefined) updates.dkimSelector = patch.dkimSelector;
    if (Object.keys(updates).length === 0) return this.getDomain(id);
    const [row] = await db.update(domains).set(updates).where(eq(domains.id, id)).returning();
    return row ? mapDomainRow(row) : null;
  }

  async deleteDomain(id: number) {
    const [row] = await db.delete(domains).where(eq(domains.id, id)).returning();
    return !!row;
  }

  // --- Relays ---
  async listRelays(): Promise<RelayConfig[]> {
    const rows = await db.select().from(relays).orderBy(relays.id);
    return serialize(rows) as unknown as RelayConfig[];
  }

  async createRelay(input: RelayInput): Promise<RelayConfig> {
    const [row] = await db
      .insert(relays)
      .values({
        name: input.name,
        provider: input.provider,
        transport: input.transport,
        endpoint: input.endpoint,
        region: input.region,
        poolName: input.poolName,
        authSecretRef: input.authSecretRef,
        secretRef: input.secretRef,
        maxMessagesPerSecond: input.maxMessagesPerSecond,
        enabled: input.enabled,
      })
      .returning();
    return serialize(row) as unknown as RelayConfig;
  }

  async updateRelay(id: number, input: Partial<RelayInput>): Promise<RelayConfig | null> {
    const updates: Partial<typeof relays.$inferInsert> = { updatedAt: new Date() };
    if (input.name !== undefined) updates.name = input.name;
    if (input.provider !== undefined) updates.provider = input.provider;
    if (input.transport !== undefined) updates.transport = input.transport;
    if (input.endpoint !== undefined) updates.endpoint = input.endpoint;
    if (input.region !== undefined) updates.region = input.region;
    if (input.poolName !== undefined) updates.poolName = input.poolName;
    if (input.authSecretRef !== undefined) updates.authSecretRef = input.authSecretRef;
    if (input.secretRef !== undefined) updates.secretRef = input.secretRef;
    if (input.maxMessagesPerSecond !== undefined) updates.maxMessagesPerSecond = input.maxMessagesPerSecond;
    if (input.enabled !== undefined) updates.enabled = input.enabled;

    const [row] = await db.update(relays).set(updates).where(eq(relays.id, id)).returning();
    return row ? (serialize(row) as unknown as RelayConfig) : null;
  }

  async deleteRelay(id: number): Promise<boolean> {
    const [row] = await db.delete(relays).where(eq(relays.id, id)).returning({ id: relays.id });
    return !!row;
  }

  // --- Suppressions ---
  async listSuppressions(): Promise<Suppression[]> {
    const rows = await db.select().from(suppressions).orderBy(desc(suppressions.createdAt));
    return serialize(rows) as unknown as Suppression[];
  }

  async suppress(input: SuppressionInput): Promise<boolean> {
    const email = input.email.toLowerCase();
    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    // A permanent suppression is never overwritten. A temporary or lapsed one is replaced.
    const [row] = await db
      .insert(suppressions)
      .values({ email, reason: input.reason, source: input.source, detail: input.detail, expiresAt })
      .onConflictDoUpdate({
        target: suppressions.email,
        set: { reason: input.reason, source: input.source, detail: input.detail, expiresAt },
        setWhere: sql`${suppressions.expiresAt} IS NOT NULL`,
      })
      .returning({ id: suppressions.id });

    const status = contactStatusForSuppression(input.reason, expiresAt !== null);
    if (status) {
      await db.update(contacts).set({ status }).where(and(sql`lower(${contacts.email}) = ${email}`, inArray(contacts.status, ["subscribed", "pending"])));
    }
    return !!row;
  }

  async unsuppress(email: string): Promise<boolean> {
    const [row] = await db.delete(suppressions).where(eq(suppressions.email, email.toLowerCase())).returning({ id: suppressions.id });
    return !!row;
  }

  async filterSuppressed(emails: string[]): Promise<string[]> {
    if (emails.length === 0) return [];
    const lower = emails.map((email) => email.toLowerCase());
    const rows = await db
      .select({ email: suppressions.email })
      .from(suppressions)
      .where(and(inArray(suppressions.email, lower), sql`(${suppressions.expiresAt} IS NULL OR ${suppressions.expiresAt} > NOW())`));
    return rows.map((row) => row.email);
  }

  // --- Send jobs ---
  async createSendJob(input: SendJobInput): Promise<SendJob> {
    const [row] = await db
      .insert(sendJobs)
      .values({ campaignId: input.campaignId, workspaceId: input.workspaceId, total: input.total, status: "queued" })
      .returning();
    return serialize(row) as unknown as SendJob;
  }

  async updateSendJob(id: number, patch: SendJobPatch): Promise<SendJob | null> {
    const updates: Partial<typeof sendJobs.$inferInsert> = { updatedAt: new Date() };
    if (patch.status !== undefined) updates.status = patch.status;
    if (patch.enqueued !== undefined) updates.enqueued = patch.enqueued;
    if (patch.sent !== undefined) updates.sent = patch.sent;
    if (patch.failed !== undefined) updates.failed = patch.failed;
    if (patch.suppressed !== undefined) updates.suppressed = patch.suppressed;
    if (patch.skipped !== undefined) updates.skipped = patch.skipped;
    if (patch.startedAt !== undefined) updates.startedAt = patch.startedAt ? new Date(patch.startedAt) : null;
    if (patch.completedAt !== undefined) updates.completedAt = patch.completedAt ? new Date(patch.completedAt) : null;

    const [row] = await db.update(sendJobs).set(updates).where(eq(sendJobs.id, id)).returning();
    return row ? (serialize(row) as unknown as SendJob) : null;
  }

  async incrementSendJob(id: number, delta: { sent: number; failed: number; suppressed: number; skipped: number }): Promise<SendJob | null> {
    const [row] = await db
      .update(sendJobs)
      .set({
        sent: sql`${sendJobs.sent} + ${delta.sent}`,
        failed: sql`${sendJobs.failed} + ${delta.failed}`,
        suppressed: sql`${sendJobs.suppressed} + ${delta.suppressed}`,
        skipped: sql`${sendJobs.skipped} + ${delta.skipped}`,
        updatedAt: new Date(),
      })
      .where(eq(sendJobs.id, id))
      .returning();
    return row ? (serialize(row) as unknown as SendJob) : null;
  }

  async getSendJob(id: number): Promise<SendJob | null> {
    const [row] = await db.select().from(sendJobs).where(eq(sendJobs.id, id)).limit(1);
    return row ? (serialize(row) as unknown as SendJob) : null;
  }

  async getLatestSendJobForCampaign(campaignId: number): Promise<SendJob | null> {
    const [row] = await db.select().from(sendJobs).where(eq(sendJobs.campaignId, campaignId)).orderBy(desc(sendJobs.id)).limit(1);
    return row ? (serialize(row) as unknown as SendJob) : null;
  }

  // --- Send log ---
  async claimSendLog(input: SendLogClaim): Promise<boolean> {
    const [row] = await db
      .insert(sendLog)
      .values({ campaignId: input.campaignId, contactId: input.contactId, jobId: input.jobId, email: input.email, status: "pending" })
      .onConflictDoNothing({ target: [sendLog.campaignId, sendLog.contactId, sendLog.jobId] })
      .returning({ id: sendLog.id });
    return !!row;
  }

  async getSendLog(campaignId: number, contactId: number, jobId: number): Promise<SendLog | null> {
    const [row] = await db
      .select()
      .from(sendLog)
      .where(and(eq(sendLog.campaignId, campaignId), eq(sendLog.contactId, contactId), eq(sendLog.jobId, jobId)))
      .limit(1);
    return row ? (serialize(row) as unknown as SendLog) : null;
  }

  async completeSendLog(input: SendLogComplete): Promise<void> {
    await db
      .update(sendLog)
      .set({
        status: input.status,
        messageId: input.messageId ?? null,
        relayId: input.relayId ?? null,
        provider: input.provider ?? null,
        error: input.error ? input.error.slice(0, 1000) : null,
        updatedAt: new Date(),
      })
      .where(and(eq(sendLog.campaignId, input.campaignId), eq(sendLog.contactId, input.contactId), eq(sendLog.jobId, input.jobId)));
  }

  async insertSendLog(input: SendLogComplete): Promise<void> {
    await db
      .insert(sendLog)
      .values({
        campaignId: input.campaignId,
        contactId: input.contactId,
        jobId: input.jobId,
        email: input.email,
        status: input.status,
        error: input.error ? input.error.slice(0, 1000) : null,
        messageId: input.messageId ?? null,
        relayId: input.relayId ?? null,
        provider: input.provider ?? null,
      })
      .onConflictDoNothing({ target: [sendLog.campaignId, sendLog.contactId, sendLog.jobId] });
  }

  async countSendLogByStatus(jobId: number): Promise<Record<SendLogStatus, number>> {
    const rows = await db
      .select({ status: sendLog.status, n: sql<number>`count(*)` })
      .from(sendLog)
      .where(eq(sendLog.jobId, jobId))
      .groupBy(sendLog.status);
    const counts: Record<SendLogStatus, number> = { pending: 0, sent: 0, failed: 0, suppressed: 0, skipped: 0 };
    for (const row of rows) counts[row.status as SendLogStatus] = Number(row.n);
    return counts;
  }

  // --- Targeted reads ---
  async getCampaign(id: number): Promise<Campaign | null> {
    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
    return row ? (serialize(row) as unknown as Campaign) : null;
  }

  async getContact(id: number): Promise<Contact | null> {
    const [row] = await db.select().from(contacts).where(eq(contacts.id, id)).limit(1);
    return row ? (serialize(row) as unknown as Contact) : null;
  }

  async getSettings(): Promise<WorkspaceSettings> {
    const [row] = await db.select().from(workspaceSettings).where(eq(workspaceSettings.id, 1)).limit(1);
    if (!row) throw new Error("Workspace settings not found.");
    return mapSettingsRow(row);
  }

  async getVerifiedDomain(): Promise<Domain | null> {
    const [row] = await db.select().from(domains).where(eq(domains.status, "verified")).orderBy(domains.id).limit(1);
    return row ? mapDomainRow(row) : null;
  }

  // --- Delivery events ---
  async recordBounceEvent(input: BounceEventInput): Promise<void> {
    await db.insert(bounceEvents).values({
      provider: input.provider,
      messageId: input.messageId ?? null,
      email: input.email.toLowerCase(),
      eventType: input.eventType,
      bounceType: input.bounceType ?? null,
      bounceSubtype: input.bounceSubtype ?? null,
      smtpCode: input.smtpCode ?? null,
      smtpResponse: input.smtpResponse ? input.smtpResponse.slice(0, 1000) : null,
      raw: input.raw ? input.raw.slice(0, 4000) : null,
    });
  }

  async recordSoftBounce(email: string, windowDays: number): Promise<number> {
    const result = await db.execute(sql`
      UPDATE contacts
      SET soft_bounce_count = CASE WHEN last_soft_bounce_at IS NOT NULL AND last_soft_bounce_at > now() - make_interval(days => ${Math.floor(windowDays)}::int) THEN soft_bounce_count + 1 ELSE 1 END,
          last_soft_bounce_at = now()
      WHERE lower(email) = ${email.toLowerCase()}
      RETURNING soft_bounce_count`);
    return Number((result.rows[0] as { soft_bounce_count?: number } | undefined)?.soft_bounce_count ?? 0);
  }

  async resetSoftBounce(email: string): Promise<void> {
    await db.execute(sql`UPDATE contacts SET soft_bounce_count = 0, last_soft_bounce_at = NULL WHERE lower(email) = ${email.toLowerCase()} AND soft_bounce_count > 0`);
  }

  async recordEmailEvent(input: EmailEventInput): Promise<boolean> {
    const [prior] = await db
      .select({ id: emailEvents.id })
      .from(emailEvents)
      .where(and(eq(emailEvents.campaignId, input.campaignId), eq(emailEvents.contactId, input.contactId), eq(emailEvents.eventType, input.eventType)))
      .limit(1);
    await db.insert(emailEvents).values({
      eventType: input.eventType,
      campaignId: input.campaignId,
      contactId: input.contactId,
      messageId: input.messageId ?? null,
      url: input.url ?? null,
      userAgent: input.userAgent ? input.userAgent.slice(0, 200) : null,
    });
    if (!prior) {
      await db
        .update(campaigns)
        .set(input.eventType === "open" ? { opens: sql`${campaigns.opens} + 1` } : { clicks: sql`${campaigns.clicks} + 1` })
        .where(eq(campaigns.id, input.campaignId));
    }
    return !prior;
  }

  async purgeOldSendLogs(days: number): Promise<number> {
    const result = await db.execute(sql`DELETE FROM send_log WHERE created_at < now() - make_interval(days => ${Math.floor(days)}::int)`);
    return result.rowCount ?? 0;
  }

  async resetProjectData() {
    await db.delete(campaigns);
    await db.delete(contacts);
    await db.delete(workflows);
    await db.delete(templates);
    await db.delete(segments);
    await db.delete(activities);
    await db.delete(dailyMetrics);
    await db.delete(sendLog);
    await db.delete(sendJobs);
    await db.delete(bounceEvents);
    await db.delete(suppressions);
  }

  async deleteProject() {
    await this.resetProjectData();
    await db.delete(relays);
    await db.delete(domains);
    await db.delete(apiKeys);
    await db.delete(teamMembers).where(eq(teamMembers.role, "Member"));
    // keep the owner so the local workspace stays usable
    await db.update(teamMembers).set({ status: "active" }).where(eq(teamMembers.role, "Admin"));
    await db.update(workspaceSettings).set({
      workspaceName: "DUMAH",
      fromName: "Dumah",
      fromEmail: "hello@dumah.email",
      replyTo: "alex@dumah.email",
      domain: "",
      plan: "Scale",
      monthlyLimit: 250000,
      publicKey: randomKey("pk"),
      defaultRelayId: null,
      routing: "[]",
    }).where(eq(workspaceSettings.id, 1));
  }
}
