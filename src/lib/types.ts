export type CampaignStatus = "sent" | "scheduled" | "draft" | "active";

export type Campaign = {
  id: number;
  name: string;
  subject: string;
  status: CampaignStatus;
  audience: string;
  recipients: number;
  delivered: number;
  opens: number;
  clicks: number;
  content: string;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Contact = {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  status: "subscribed" | "unsubscribed" | "pending";
  segment: string;
  createdAt: string;
  lastActiveAt: string;
};

export type Workflow = {
  id: number;
  name: string;
  description: string;
  trigger: string;
  status: "active" | "paused" | "draft";
  steps: number;
  entered: number;
  completed: number;
  updatedAt: string;
};

export type Template = {
  id: number;
  name: string;
  category: string;
  subject: string;
  content: string;
  accent: "sage" | "sand" | "lavender" | "sky" | "rose" | "gold";
  updatedAt: string;
};

export type Activity = {
  id: number;
  type: "campaign" | "contact" | "workflow" | "domain";
  title: string;
  detail: string;
  createdAt: string;
};

export type DailyMetric = {
  id: number;
  day: string;
  delivered: number;
  opens: number;
  clicks: number;
  contacts: number;
  unsubscribes: number;
};

export type WorkspaceSettings = {
  id: number;
  workspaceName: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  timezone: string;
  domain: string;
  plan: string;
  monthlyLimit: number;
  publicKey: string | null;
  emailTracking: string;
  customerLanguage: string;
};

export type SegmentRule = {
  field: "segment" | "status" | "emailDomain";
  operator: "is" | "is_not" | "contains";
  value: string;
};

export type Segment = {
  id: number;
  name: string;
  description: string;
  type: "rules" | "manual";
  rules: SegmentRule[];
  createdAt: string;
};

export type ApiKey = {
  id: number;
  name: string;
  key: string;
  access: string;
  scope: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
};

export type TeamMember = {
  id: number;
  name: string;
  email: string;
  role: "Owner" | "Admin" | "Member" | "Viewer";
  status: "active" | "invited";
  createdAt: string;
};

export type Domain = {
  id: number;
  domain: string;
  status: "pending" | "verified";
  createdAt: string;
};

export type DashboardData = {
  campaigns: Campaign[];
  contacts: Contact[];
  workflows: Workflow[];
  templates: Template[];
  activities: Activity[];
  metrics: DailyMetric[];
  settings: WorkspaceSettings;
  segments: Segment[];
  apiKeys: ApiKey[];
  teamMembers: TeamMember[];
  domains: Domain[];
};

export const CONTACT_TOTAL = 24892;

export type DashboardView =
  | "dashboard"
  | "activity"
  | "analytics"
  | "contacts"
  | "segments"
  | "campaigns"
  | "campaign-create"
  | "workflows"
  | "templates"
  | "settings";

export type SettingsTab = "general" | "team" | "security" | "billing" | "domains" | "smtp" | "data";
