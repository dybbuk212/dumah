import type { D1Database } from "@cloudflare/workers-types";
import type { Campaign, Contact, Domain, RelayConfig, SendQueueMessage, WorkspaceSettings } from "@/lib/types";
import { sendCampaignEmail } from "@/lib/mail/send";
import { mintUnsubscribeToken } from "@/lib/mail/unsub-token";
import { getStore } from "@/lib/storage";
import type { WorkspaceStore } from "@/lib/storage/types";

export type ProcessOutcome = "sent" | "failed" | "suppressed" | "skipped";
export type ProcessResult = { outcome: ProcessOutcome; jobId: number };

export type BatchCache = {
  settings?: WorkspaceSettings;
  domain?: Domain | null;
  relays?: RelayConfig[];
  campaigns: Map<number, Campaign | null>;
  contacts: Map<number, Contact | null>;
};

export function createBatchCache(): BatchCache {
  return { campaigns: new Map(), contacts: new Map() };
}

export type QueueEnv = Record<string, unknown> & { UNSUB_SECRET: string; DUMAH_DB?: D1Database };

function contextEnv(env: QueueEnv): Record<string, string | undefined> {
  const fromProcess = typeof process !== "undefined" ? (process.env as Record<string, string | undefined>) : {};
  const fromEnv: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === "string") fromEnv[key] = value;
  }
  return { ...fromProcess, ...fromEnv };
}

export async function processOne(msg: SendQueueMessage, env: QueueEnv, cache: BatchCache = createBatchCache()): Promise<ProcessResult> {
  const store = await getStore(env.DUMAH_DB ? { DUMAH_DB: env.DUMAH_DB } : undefined);
  const job = await store.getSendJob(msg.jobId);
  if (job?.status === "cancelled") {
    await store.insertSendLog({
      campaignId: msg.campaignId, contactId: msg.contactId, jobId: msg.jobId,
      email: `contact-${msg.contactId}`, status: "skipped", error: "job cancelled",
    });
    return { outcome: "skipped", jobId: msg.jobId };
  }
  const claimed = await store.claimSendLog({
    campaignId: msg.campaignId, contactId: msg.contactId, jobId: msg.jobId, email: `contact-${msg.contactId}`,
  });
  if (!claimed) {
    const existing = await store.getSendLog(msg.campaignId, msg.contactId, msg.jobId);
    if (existing?.status === "sent") return { outcome: "sent", jobId: msg.jobId };
    if (existing?.status === "suppressed") return { outcome: "suppressed", jobId: msg.jobId };
    if (existing?.status === "skipped") return { outcome: "skipped", jobId: msg.jobId };
  }
  const ctx = await loadContext(msg.campaignId, msg.contactId, store, cache);
  if (!ctx) {
    await store.completeSendLog({
      campaignId: msg.campaignId, contactId: msg.contactId, jobId: msg.jobId,
      email: `contact-${msg.contactId}`, status: "skipped", error: "context missing",
    });
    return { outcome: "skipped", jobId: msg.jobId };
  }
  const { campaign, contact, settings, domain, relays } = ctx;
  await store.completeSendLog({
    campaignId: msg.campaignId, contactId: msg.contactId, jobId: msg.jobId, email: contact.email, status: "pending",
  });
  const suppressed = await store.filterSuppressed([contact.email]);
  if (suppressed.length > 0) {
    await store.completeSendLog({
      campaignId: msg.campaignId, contactId: msg.contactId, jobId: msg.jobId,
      email: contact.email, status: "suppressed", error: "suppressed before send",
    });
    return { outcome: "suppressed", jobId: msg.jobId };
  }
  try {
    const unsubscribeToken = await mintUnsubscribeToken(campaign.id, contact.id, env.UNSUB_SECRET);
    const result = await sendCampaignEmail(
      { campaign, contact, settings, workspaceId: String(settings.id), unsubscribeToken },
      { relays, settings, domain, workspaceId: String(settings.id), env: contextEnv(env) },
    );
    await store.completeSendLog({
      campaignId: msg.campaignId, contactId: msg.contactId, jobId: msg.jobId, email: contact.email,
      status: "sent", messageId: result.messageId, relayId: result.relayId, provider: result.provider,
    });
    return { outcome: "sent", jobId: msg.jobId };
  } catch (error) {
    const errMsg = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    if (isHardBounceError(errMsg)) {
      await store.suppress({
        email: contact.email.toLowerCase(), reason: "hard_bounce",
        source: "provider_send_error", detail: errMsg.slice(0, 500),
      });
      await store.completeSendLog({
        campaignId: msg.campaignId, contactId: msg.contactId, jobId: msg.jobId,
        email: contact.email, status: "suppressed", error: errMsg.slice(0, 500),
      });
      return { outcome: "suppressed", jobId: msg.jobId };
    }
    await store.completeSendLog({
      campaignId: msg.campaignId, contactId: msg.contactId, jobId: msg.jobId,
      email: contact.email, status: "failed", error: errMsg.slice(0, 1000),
    });
    throw error;
  }
}

async function loadContext(campaignId: number, contactId: number, store: WorkspaceStore, cache: BatchCache) {
  if (!cache.settings) cache.settings = await store.getSettings();
  if (cache.domain === undefined) cache.domain = await store.getVerifiedDomain();
  if (!cache.relays) cache.relays = await store.listRelays();
  let campaign = cache.campaigns.get(campaignId);
  if (campaign === undefined) {
    campaign = await store.getCampaign(campaignId);
    cache.campaigns.set(campaignId, campaign);
  }
  let contact = cache.contacts.get(contactId);
  if (contact === undefined) {
    contact = await store.getContact(contactId);
    cache.contacts.set(contactId, contact);
  }
  if (!campaign || !contact || !cache.settings || !cache.domain) return null;
  return { campaign, contact, settings: cache.settings, domain: cache.domain, relays: cache.relays ?? [] };
}

function isHardBounceError(message: string): boolean {
  return /5\.\d\.\d|550|551|552|553|554|user unknown|no such user|does not exist|address rejected|mailbox not found/i.test(message);
}
