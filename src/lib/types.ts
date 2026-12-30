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
  description: string;
  /** Overrides the workspace sender name for this campaign. null = use the workspace setting. */
  fromName: string | null;
  replyTo: string | null;
  /** "project" follows Settings → Email tracking; "always" and "never" override it. */
  tracking: "project" | "always" | "never";
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Contact = {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  status: "subscribed" | "unsubscribed" | "pending" | "bounced" | "complained";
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
  defaultRelayId: number | null;
  routing: RelayRoutingRule[];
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
  defaultRelayId: number | null;
  dkimSelector: string | null;
  dnsRecords: DnsRecord[];
  providerRef: string | null;
  lastVerifiedAt: string | null;
};

export type DnssecGuidance = {
  title: string;
  steps: string[];
  detail: string;
};

export type DnsRecord = {
  type: "TXT" | "CNAME" | "MX";
  name: string;
  value: string;
  purpose: "SPF" | "DKIM" | "DMARC" | "RETURN_PATH" | "OTHER";
  status?: "verified" | "pending" | "failed";
  optional?: boolean;
  priority?: number;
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
  relays: RelayConfig[];
  suppressions: Suppression[];
  suppressionCounts: {
    hardBounce: number;
    complaint: number;
    sharmotaInvalid: number;
  };
};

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

// ============================================================
// Mail delivery: relays, suppressions, send jobs
// ============================================================

export type RelayProvider = "ses" | "postmark" | "resend" | "powermta";
export type RelayTransport = "http" | "smtp-bridge";

export type RelayRoutingRule = {
  recipientDomains: string[];
  provider: RelayProvider;
  relayId?: number;
};

export type RelayConfig = {
  id: number;
  name: string;
  provider: RelayProvider;
  transport: RelayTransport;
  endpoint: string;
  region: string | null;
  poolName: string | null;
  /** Name of the secret that holds the provider credential. Never the credential itself. */
  authSecretRef: string;
  secretRef: string | null;
  maxMessagesPerSecond: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type RelayInput = Omit<RelayConfig, "id" | "createdAt" | "updatedAt">;

export type SuppressionReason =
  | "hard_bounce"
  | "complaint"
  | "unsubscribe"
  | "sharmota_invalid"
  | "sharmota_role"
  | "manual";

export type Suppression = {
  id: number;
  email: string;
  reason: SuppressionReason;
  source: string;
  detail: string;
  expiresAt: string | null;
  createdAt: string;
};

export type SuppressionInput = Pick<Suppression, "email" | "reason" | "source" | "detail"> & {
  expiresAt?: string | null;
};

export type SendJobStatus = "queued" | "sending" | "sent" | "partial" | "failed" | "cancelled";

export type SendJob = {
  id: number;
  campaignId: number;
  workspaceId: number;
  status: SendJobStatus;
  total: number;
  enqueued: number;
  sent: number;
  failed: number;
  suppressed: number;
  skipped: number;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SendLogStatus = "pending" | "sent" | "failed" | "suppressed" | "skipped";

export type SendLog = {
  id: number;
  campaignId: number;
  contactId: number;
  jobId: number;
  email: string;
  relayId: number | null;
  provider: string | null;
  messageId: string | null;
  status: SendLogStatus;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SendQueueMessage = {
  v: 1;
  campaignId: number;
  contactId: number;
  jobId: number;
  workspaceId: number;
  enqueuedAt: number;
  idempotencyKey: string;
  /** Public origin of the app, captured when the send was started. Used for unsubscribe and tracking links. */
  baseUrl?: string;
};
