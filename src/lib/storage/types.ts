import type {
  ApiKey,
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

export type CampaignInput = {
  name: string;
  subject: string;
  audience?: string;
  content?: string;
  status?: "draft" | "scheduled" | "sent" | "active";
  recipients?: number;
  delivered?: number;
};

export type ContactInput = {
  email: string;
  firstName: string;
  lastName?: string;
  segment?: string;
  status?: Contact["status"];
};

export type WorkflowInput = {
  name: string;
  description: string;
  trigger?: string;
  status?: Workflow["status"];
};

export type SettingsInput = Partial<
  Omit<WorkspaceSettings, "id" | "plan" | "monthlyLimit" | "publicKey">
> & { publicKey?: string };

export type SegmentInput = {
  name: string;
  description?: string;
  type?: "rules" | "manual";
  rules?: SegmentRule[];
};

export interface WorkspaceStore {
  getDashboardData(): Promise<DashboardData>;
  ping(): Promise<void>;
  createCampaign(input: CampaignInput): Promise<Campaign>;
  updateCampaign(id: number, input: Partial<CampaignInput>): Promise<Campaign | null>;
  deleteCampaign(id: number): Promise<Campaign | null>;
  createContact(input: ContactInput): Promise<Contact>;
  updateContact(id: number, input: Partial<ContactInput>): Promise<Contact | null>;
  deleteContact(id: number): Promise<Contact | null>;
  createWorkflow(input: WorkflowInput): Promise<Workflow>;
  updateWorkflow(id: number, input: Partial<WorkflowInput>): Promise<Workflow | null>;
  deleteWorkflow(id: number): Promise<Workflow | null>;
  updateSettings(input: SettingsInput): Promise<WorkspaceSettings | null>;
  createSegment(input: SegmentInput): Promise<Segment>;
  deleteSegment(id: number): Promise<Segment | null>;
  createApiKey(name: string): Promise<{ key: string; apiKey: ApiKey }>;
  revokeApiKey(id: number): Promise<boolean>;
  rollPublicKey(): Promise<string>;
  inviteTeamMember(email: string, role: TeamMember["role"]): Promise<TeamMember>;
  updateTeamMemberRole(id: number, role: TeamMember["role"]): Promise<TeamMember | null>;
  removeTeamMember(id: number): Promise<boolean>;
  createDomain(domain: string): Promise<Domain>;
  verifyDomain(id: number): Promise<Domain | null>;
  deleteDomain(id: number): Promise<boolean>;
  resetProjectData(): Promise<void>;
  deleteProject(): Promise<void>;
}
