import { randomBytes } from "crypto";
import { db } from "@/db";
import { ensureSeed } from "@/db/seed";
import {
  activities,
  apiKeys,
  campaigns,
  contacts,
  dailyMetrics,
  domains,
  segments,
  teamMembers,
  templates,
  workflows,
  workspaceSettings,
} from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import type {
  Campaign,
  Contact,
  DashboardData,
  Domain,
  Segment,
  SegmentRule,
  TeamMember,
  Workflow,
  WorkspaceSettings,
} from "@/lib/types";
import type {
  CampaignInput,
  ContactInput,
  SegmentInput,
  SettingsInput,
  WorkflowInput,
  WorkspaceStore,
} from "@/lib/storage/types";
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
    const [campaignRows, contactRows, workflowRows, templateRows, activityRows, metricRows, settingsRows, segmentRows, keyRows, memberRows, domainRows] =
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
      ]);

    return serialize({
      campaigns: campaignRows,
      contacts: contactRows,
      workflows: workflowRows,
      templates: templateRows,
      activities: activityRows,
      metrics: metricRows,
      settings: settingsRows[0] ?? null,
      segments: segmentRows.map(mapSegment),
      apiKeys: keyRows.map((row) => ({ ...row, key: maskSecret(row.key) })),
      teamMembers: memberRows,
      domains: domainRows,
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
    const [settings] = await db.update(workspaceSettings).set(updates).where(eq(workspaceSettings.id, 1)).returning();
    return settings ? (serialize(settings) as unknown as WorkspaceSettings) : null;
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
    return serialize(row) as unknown as Domain;
  }

  async verifyDomain(id: number) {
    const [row] = await db.update(domains).set({ status: "verified" }).where(eq(domains.id, id)).returning();
    return row ? (serialize(row) as unknown as Domain) : null;
  }

  async deleteDomain(id: number) {
    const [row] = await db.delete(domains).where(eq(domains.id, id)).returning();
    return !!row;
  }

  async resetProjectData() {
    await db.delete(campaigns);
    await db.delete(contacts);
    await db.delete(workflows);
    await db.delete(templates);
    await db.delete(segments);
    await db.delete(activities);
    await db.delete(dailyMetrics);
  }

  async deleteProject() {
    await this.resetProjectData();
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
      domain: "dumah.email",
      plan: "Scale",
      monthlyLimit: 250000,
      publicKey: randomKey("pk"),
    }).where(eq(workspaceSettings.id, 1));
  }
}
