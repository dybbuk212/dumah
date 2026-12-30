import {
  boolean,
  date,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const campaigns = pgTable("campaigns", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  status: text("status").notNull().default("draft"),
  audience: text("audience").notNull().default("All subscribers"),
  recipients: integer("recipients").notNull().default(0),
  delivered: integer("delivered").notNull().default(0),
  opens: integer("opens").notNull().default(0),
  clicks: integer("clicks").notNull().default(0),
  content: text("content").notNull().default(""),
  description: text("description").notNull().default(""),
  fromName: text("from_name"),
  replyTo: text("reply_to"),
  tracking: text("tracking").notNull().default("project"),
  sentAt: timestamp("sent_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const contacts = pgTable("contacts", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull().default(""),
  status: text("status").notNull().default("subscribed"),
  segment: text("segment").notNull().default("Newsletter"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  lastActiveAt: timestamp("last_active_at").notNull().defaultNow(),
  softBounceCount: integer("soft_bounce_count").notNull().default(0),
  lastSoftBounceAt: timestamp("last_soft_bounce_at"),
});

export const workflows = pgTable("workflows", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  trigger: text("trigger").notNull(),
  status: text("status").notNull().default("active"),
  steps: integer("steps").notNull().default(0),
  entered: integer("entered").notNull().default(0),
  completed: integer("completed").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const templates = pgTable("templates", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull().default("Marketing"),
  subject: text("subject").notNull(),
  content: text("content").notNull(),
  accent: text("accent").notNull().default("sage"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const activities = pgTable("activities", {
  id: serial("id").primaryKey(),
  type: text("type").notNull(),
  title: text("title").notNull(),
  detail: text("detail").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const dailyMetrics = pgTable(
  "daily_metrics",
  {
    id: serial("id").primaryKey(),
    day: date("day").notNull(),
    delivered: integer("delivered").notNull().default(0),
    opens: integer("opens").notNull().default(0),
    clicks: integer("clicks").notNull().default(0),
    contacts: integer("contacts").notNull().default(0),
    unsubscribes: integer("unsubscribes").notNull().default(0),
  },
  (table) => [uniqueIndex("daily_metrics_day_idx").on(table.day)],
);

export const workspaceSettings = pgTable("workspace_settings", {
  id: integer("id").primaryKey().default(1),
  workspaceName: text("workspace_name").notNull().default("DUMAH"),
  fromName: text("from_name").notNull().default("Dumah"),
  fromEmail: text("from_email").notNull().default("hello@dumah.email"),
  replyTo: text("reply_to").notNull().default("alex@dumah.email"),
  timezone: text("timezone").notNull().default("America/New_York"),
  domain: text("domain").notNull().default("dumah.email"),
  plan: text("plan").notNull().default("Scale"),
  monthlyLimit: integer("monthly_limit").notNull().default(250000),
  publicKey: text("public_key"),
  emailTracking: text("email_tracking").notNull().default("enabled"),
  customerLanguage: text("customer_language").notNull().default("English (US)"),
  defaultRelayId: integer("default_relay_id"),
  routing: text("routing").notNull().default("[]"),
});

export const segments = pgTable("segments", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  type: text("type").notNull().default("rules"),
  rules: text("rules").notNull().default("[]"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const apiKeys = pgTable("api_keys", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  key: text("key").notNull(),
  access: text("access").notNull().default("Full access"),
  scope: text("scope").notNull().default("Any domain"),
  lastUsedAt: timestamp("last_used_at"),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const teamMembers = pgTable("team_members", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  role: text("role").notNull().default("Member"),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const domains = pgTable("domains", {
  id: serial("id").primaryKey(),
  domain: text("domain").notNull().unique(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  defaultRelayId: integer("default_relay_id"),
  dkimSelector: text("dkim_selector"),
  dnsRecords: text("dns_records").notNull().default("[]"),
  providerRef: text("provider_ref"),
  lastVerifiedAt: timestamp("last_verified_at"),
});

export const relays = pgTable("relays", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  provider: text("provider").notNull(),
  transport: text("transport").notNull(),
  endpoint: text("endpoint").notNull().default(""),
  region: text("region"),
  poolName: text("pool_name"),
  authSecretRef: text("auth_secret_ref").notNull(),
  secretRef: text("secret_ref"),
  maxMessagesPerSecond: integer("max_messages_per_second").notNull().default(0),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const suppressions = pgTable("suppressions", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  reason: text("reason").notNull(),
  source: text("source").notNull(),
  detail: text("detail").notNull().default(""),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const bounceEvents = pgTable("bounce_events", {
  id: serial("id").primaryKey(),
  provider: text("provider").notNull(),
  messageId: text("message_id"),
  email: text("email").notNull(),
  eventType: text("event_type").notNull(),
  bounceType: text("bounce_type"),
  bounceSubtype: text("bounce_subtype"),
  smtpCode: text("smtp_code"),
  smtpResponse: text("smtp_response"),
  raw: text("raw"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const sendJobs = pgTable("send_jobs", {
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id").notNull(),
  workspaceId: integer("workspace_id").notNull(),
  status: text("status").notNull().default("queued"),
  total: integer("total").notNull(),
  enqueued: integer("enqueued").notNull().default(0),
  sent: integer("sent").notNull().default(0),
  failed: integer("failed").notNull().default(0),
  suppressed: integer("suppressed").notNull().default(0),
  skipped: integer("skipped").notNull().default(0),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const sendLog = pgTable("send_log", {
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id").notNull(),
  contactId: integer("contact_id").notNull(),
  jobId: integer("job_id").notNull(),
  email: text("email").notNull(),
  relayId: integer("relay_id"),
  provider: text("provider"),
  messageId: text("message_id"),
  status: text("status").notNull(),
  error: text("error"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const emailEvents = pgTable("email_events", {
  id: serial("id").primaryKey(),
  eventType: text("event_type").notNull(),
  campaignId: integer("campaign_id").notNull(),
  contactId: integer("contact_id").notNull(),
  messageId: text("message_id"),
  url: text("url"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const schema = {
  campaigns, contacts, workflows, templates, activities, dailyMetrics, workspaceSettings, segments, apiKeys, teamMembers, domains, relays, suppressions, bounceEvents, sendJobs, sendLog, emailEvents,
};

export type Campaign = typeof campaigns.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type Workflow = typeof workflows.$inferSelect;
export type Template = typeof templates.$inferSelect;
export type Activity = typeof activities.$inferSelect;
export type DailyMetric = typeof dailyMetrics.$inferSelect;
export type WorkspaceSettings = typeof workspaceSettings.$inferSelect;
export type Segment = typeof segments.$inferSelect;
export type ApiKey = typeof apiKeys.$inferSelect;
export type TeamMember = typeof teamMembers.$inferSelect;
export type Domain = typeof domains.$inferSelect;
export type Relay = typeof relays.$inferSelect;
export type SuppressionRow = typeof suppressions.$inferSelect;
export type SendJobRow = typeof sendJobs.$inferSelect;
export type SendLogRow = typeof sendLog.$inferSelect;
