import { beforeEach, describe, expect, it, vi } from "vitest";
import { createBatchCache, processOne, trackingEnabled } from "@/lib/queue/process-message";
import type { Campaign, Contact, Domain, RelayConfig, SendJob, WorkspaceSettings } from "@/lib/types";

vi.mock("@/lib/mail/send", () => ({ sendCampaignEmail: vi.fn() }));
vi.mock("@/lib/mail/unsub-token", () => ({ mintUnsubscribeToken: vi.fn().mockResolvedValue("test-token") }));

let currentStore: unknown;
vi.mock("@/lib/storage", () => ({ getStore: vi.fn(async () => currentStore) }));

import { sendCampaignEmail } from "@/lib/mail/send";

const campaign: Campaign = {
  id: 42, name: "Spring Launch", subject: "Hello", status: "active",
  audience: "Newsletter", recipients: 100, delivered: 0, opens: 0, clicks: 0,
  content: "<p>Hi</p>", description: "", fromName: null, replyTo: null, tracking: "project", sentAt: null,
  createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
};
const contact: Contact = {
  id: 7, email: "alice@example.com", firstName: "Alice", lastName: "Doe",
  status: "subscribed", segment: "Newsletter",
  createdAt: "2026-01-01T00:00:00Z", lastActiveAt: "2026-01-01T00:00:00Z",
};
const settings = {
  id: 1, workspaceName: "Dumah", fromName: "Dumah",
  fromEmail: "noreply@promo.dumah.io", replyTo: "hello@dumah.io",
  timezone: "UTC", domain: "promo.dumah.io", plan: "pro",
  monthlyLimit: 100000, publicKey: null, emailTracking: "on",
  customerLanguage: "en", defaultRelayId: 1, routing: [],
} as WorkspaceSettings;
const domain = {
  id: 1, domain: "promo.dumah.io", status: "verified",
  createdAt: "2026-01-01T00:00:00Z", defaultRelayId: 1, dkimSelector: "selector1",
} as Domain;
const relay = {
  id: 1, name: "SES", provider: "ses", transport: "http", endpoint: "",
  region: "us-east-1", poolName: null,
  authSecretRef: "SES_ACCESS_KEY_ID", secretRef: "SES_SECRET_ACCESS_KEY",
  maxMessagesPerSecond: 0, enabled: true,
  createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
} as RelayConfig;
const job = {
  id: 99, campaignId: 42, workspaceId: 1, status: "sending",
  total: 1, enqueued: 1, sent: 0, failed: 0, suppressed: 0, skipped: 0,
  startedAt: "2026-01-01T00:00:00Z", completedAt: null,
  createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
} as SendJob;

type SendLogState = { status: string; updatedAt?: string; messageId?: string };
type FakeState = {
  sendLogs: Map<string, SendLogState>;
  suppressions: Set<string>;
  cancelledJobs: Set<number>;
  missingContact: boolean;
  softBounces: number;
};

const key = (campaignId: number, contactId: number, jobId: number) => `${campaignId}:${contactId}:${jobId}`;

function createFakeStore(state: FakeState) {
  return {
    claimSendLog: vi.fn(async (input: { campaignId: number; contactId: number; jobId: number; email: string }) => {
      const k = key(input.campaignId, input.contactId, input.jobId);
      if (state.sendLogs.has(k)) return false;
      state.sendLogs.set(k, { status: "pending", updatedAt: new Date().toISOString() });
      return true;
    }),
    getSendLog: vi.fn(async (campaignId: number, contactId: number, jobId: number) => {
      const row = state.sendLogs.get(key(campaignId, contactId, jobId));
      return row ? { ...row, campaignId, contactId, jobId, email: contact.email } : null;
    }),
    completeSendLog: vi.fn(async (input: { campaignId: number; contactId: number; jobId: number; status: string; messageId?: string }) => {
      const k = key(input.campaignId, input.contactId, input.jobId);
      state.sendLogs.set(k, { ...(state.sendLogs.get(k) ?? {}), status: input.status, messageId: input.messageId, updatedAt: new Date().toISOString() });
    }),
    insertSendLog: vi.fn(async (input: { campaignId: number; contactId: number; jobId: number; status: string }) => {
      const k = key(input.campaignId, input.contactId, input.jobId);
      if (!state.sendLogs.has(k)) state.sendLogs.set(k, { status: input.status, updatedAt: new Date().toISOString() });
    }),
    filterSuppressed: vi.fn(async (emails: string[]) => emails.filter((email) => state.suppressions.has(email.toLowerCase()))),
    getContact: vi.fn(async (id: number) => (state.missingContact || id !== contact.id ? null : contact)),
    getCampaign: vi.fn(async (id: number) => (id === campaign.id ? campaign : null)),
    getSettings: vi.fn(async () => settings),
    getVerifiedDomain: vi.fn(async () => domain),
    listRelays: vi.fn(async () => [relay]),
    getSendJob: vi.fn(async (id: number) => ({ ...job, status: state.cancelledJobs.has(id) ? "cancelled" : "sending" })),
    suppress: vi.fn(async (input: { email: string }) => {
      state.suppressions.add(input.email.toLowerCase());
      return true;
    }),
    recordBounceEvent: vi.fn(async () => undefined),
    recordSoftBounce: vi.fn(async () => state.softBounces),
    resetSoftBounce: vi.fn(async () => undefined),
  };
}

function freshState(overrides: Partial<FakeState> = {}): FakeState {
  return { sendLogs: new Map(), suppressions: new Set(), cancelledJobs: new Set(), missingContact: false, softBounces: 1, ...overrides };
}

const message = {
  v: 1 as const, campaignId: 42, contactId: 7, jobId: 99, baseUrl: "https://app.example.com",
  workspaceId: 1, enqueuedAt: Date.now(), idempotencyKey: "c42-u7-j99",
};
const env = { UNSUB_SECRET: "test-secret" } as never;

beforeEach(() => {
  vi.clearAllMocks();
  currentStore = null;
});

describe("processOne — happy path", () => {
  it("sends and marks sent", async () => {
    const state = freshState();
    currentStore = createFakeStore(state);
    vi.mocked(sendCampaignEmail).mockResolvedValue({ messageId: "<test@dumah.io>", relayId: 1, provider: "ses", reason: "domain default" });

    const result = await processOne(message, env, createBatchCache());
    expect(result.outcome).toBe("sent");
    expect(sendCampaignEmail).toHaveBeenCalledTimes(1);
    expect(state.sendLogs.get("42:7:99")?.status).toBe("sent");
  });

  it("resets the soft-bounce streak after a delivery", async () => {
    const state = freshState();
    const store = createFakeStore(state);
    currentStore = store;
    vi.mocked(sendCampaignEmail).mockResolvedValue({ messageId: "<a@dumah.io>", relayId: 1, provider: "ses", reason: "" });

    await processOne(message, env, createBatchCache());
    expect(store.resetSoftBounce).toHaveBeenCalledWith("alice@example.com");
  });

  it("passes the base URL and tracking settings to the mailer", async () => {
    const state = freshState();
    currentStore = createFakeStore(state);
    vi.mocked(sendCampaignEmail).mockResolvedValue({ messageId: "<a@dumah.io>", relayId: 1, provider: "ses", reason: "" });

    await processOne(message, env, createBatchCache());
    const [input] = vi.mocked(sendCampaignEmail).mock.calls[0];
    expect(input.baseUrl).toBe("https://app.example.com");
    expect(input.tracking).toEqual({ secret: "test-secret", opens: true, clicks: true });
  });
});

describe("processOne — idempotency", () => {
  it("does not resend after success", async () => {
    const state = freshState({ sendLogs: new Map([["42:7:99", { status: "sent", messageId: "<prior@dumah.io>" }]]) });
    currentStore = createFakeStore(state);

    const result = await processOne(message, env, createBatchCache());
    expect(result.outcome).toBe("sent");
    expect(sendCampaignEmail).not.toHaveBeenCalled();
  });

  it("retries after a failure", async () => {
    const state = freshState({ sendLogs: new Map([["42:7:99", { status: "failed" }]]) });
    currentStore = createFakeStore(state);
    vi.mocked(sendCampaignEmail).mockResolvedValue({ messageId: "<retry@dumah.io>", relayId: 1, provider: "ses", reason: "" });

    const result = await processOne(message, env, createBatchCache());
    expect(result.outcome).toBe("sent");
    expect(sendCampaignEmail).toHaveBeenCalledTimes(1);
  });

  it("does not double-send while another worker holds the claim", async () => {
    const state = freshState({
      sendLogs: new Map([["42:7:99", { status: "pending", updatedAt: new Date().toISOString() }]]),
    });
    currentStore = createFakeStore(state);

    const result = await processOne(message, env, createBatchCache());
    expect(result.outcome).toBe("duplicate");
    expect(sendCampaignEmail).not.toHaveBeenCalled();
  });

  it("retries a stale claim left behind by a crashed send", async () => {
    const state = freshState({
      sendLogs: new Map([["42:7:99", { status: "pending", updatedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString() }]]),
    });
    currentStore = createFakeStore(state);
    vi.mocked(sendCampaignEmail).mockResolvedValue({ messageId: "<stale@dumah.io>", relayId: 1, provider: "ses", reason: "" });

    const result = await processOne(message, env, createBatchCache());
    expect(result.outcome).toBe("sent");
    expect(sendCampaignEmail).toHaveBeenCalledTimes(1);
  });
});

describe("processOne — suppression", () => {
  it("skips a suppressed address without sending", async () => {
    const state = freshState({ suppressions: new Set(["alice@example.com"]) });
    currentStore = createFakeStore(state);

    const result = await processOne(message, env, createBatchCache());
    expect(result.outcome).toBe("suppressed");
    expect(sendCampaignEmail).not.toHaveBeenCalled();
  });
});

describe("processOne — provider errors", () => {
  it("auto-suppresses on a 550 hard bounce", async () => {
    const state = freshState();
    currentStore = createFakeStore(state);
    vi.mocked(sendCampaignEmail).mockRejectedValue(new Error("550 5.1.1 user unknown"));

    const result = await processOne(message, env, createBatchCache());
    expect(result.outcome).toBe("suppressed");
    expect(state.suppressions.has("alice@example.com")).toBe(true);
  });

  it("never suppresses a contact over a provider outage", async () => {
    const state = freshState();
    currentStore = createFakeStore(state);
    vi.mocked(sendCampaignEmail).mockRejectedValue(new Error("SES 400: Configuration set does not exist (request 1798603550123)"));

    await expect(processOne(message, env, createBatchCache())).rejects.toThrow();
    expect(state.suppressions.size).toBe(0);
  });

  it("counts a mailbox-full bounce without suppressing the first time", async () => {
    const state = freshState({ softBounces: 1 });
    currentStore = createFakeStore(state);
    vi.mocked(sendCampaignEmail).mockRejectedValue(new Error("452 4.2.2 mailbox full"));

    await expect(processOne(message, env, createBatchCache())).rejects.toThrow(/452/);
    expect(state.suppressions.size).toBe(0);
  });

  it("suppresses after the third soft bounce", async () => {
    const state = freshState({ softBounces: 3 });
    currentStore = createFakeStore(state);
    vi.mocked(sendCampaignEmail).mockRejectedValue(new Error("452 4.2.2 mailbox full"));

    const result = await processOne(message, env, createBatchCache());
    expect(result.outcome).toBe("suppressed");
    expect(state.suppressions.has("alice@example.com")).toBe(true);
  });

  it("does not count a queue retry of a failed message again", async () => {
    const state = freshState({ sendLogs: new Map([["42:7:99", { status: "failed" }]]) });
    const store = createFakeStore(state);
    currentStore = store;
    vi.mocked(sendCampaignEmail).mockRejectedValue(new Error("452 4.2.2 mailbox full"));

    await expect(processOne(message, env, createBatchCache())).rejects.toThrow();
    expect(store.recordSoftBounce).not.toHaveBeenCalled();
  });

  it("fails and rethrows on a 503 transient error", async () => {
    const state = freshState();
    currentStore = createFakeStore(state);
    vi.mocked(sendCampaignEmail).mockRejectedValue(new Error("SES 503"));

    await expect(processOne(message, env, createBatchCache())).rejects.toThrow(/503/);
    expect(state.sendLogs.get("42:7:99")?.status).toBe("failed");
    expect(state.suppressions.size).toBe(0);
  });
});

describe("processOne — cancellation and missing context", () => {
  it("skips a cancelled job", async () => {
    const state = freshState({ cancelledJobs: new Set([99]) });
    currentStore = createFakeStore(state);

    const result = await processOne(message, env, createBatchCache());
    expect(result.outcome).toBe("skipped");
    expect(sendCampaignEmail).not.toHaveBeenCalled();
  });

  it("skips a missing contact", async () => {
    const state = freshState({ missingContact: true });
    currentStore = createFakeStore(state);

    const result = await processOne(message, env, createBatchCache());
    expect(result.outcome).toBe("skipped");
  });
});

describe("trackingEnabled", () => {
  it("follows the workspace setting by default", () => {
    expect(trackingEnabled("project", "enabled")).toBe(true);
    expect(trackingEnabled("project", "disabled")).toBe(false);
  });
  it("lets a campaign force tracking on or off", () => {
    expect(trackingEnabled("never", "enabled")).toBe(false);
    expect(trackingEnabled("always", "disabled")).toBe(true);
  });
});

describe("processOne — per-campaign tracking", () => {
  it("sends without tracking when the campaign opts out", async () => {
    const state = freshState();
    const store = createFakeStore(state);
    store.getCampaign = vi.fn(async () => ({ ...campaign, tracking: "never" as const }));
    currentStore = store;
    vi.mocked(sendCampaignEmail).mockResolvedValue({ messageId: "<a@dumah.io>", relayId: 1, provider: "ses", reason: "" });

    await processOne(message, env, createBatchCache());
    expect(vi.mocked(sendCampaignEmail).mock.calls[0][0].tracking).toBeUndefined();
  });
});
