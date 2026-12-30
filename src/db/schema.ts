import {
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
});

export const schema = {
  campaigns, contacts, workflows, templates, activities, dailyMetrics, workspaceSettings, segments, apiKeys, teamMembers, domains,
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
