import type { D1Database } from "@cloudflare/workers-types";
import type {
  Campaign,
  Contact,
  Domain,
  RelayConfig,
  SendQueueMessage,
  WorkspaceSettings,
} from "@/lib/types";
import { applyBounce, classifySendError } from "@/lib/hygiene/bounces";
import { sendCampaignEmail } from "@/lib/mail/send";
import { mintUnsubscribeToken } from "@/lib/mail/unsub-token";
import { getStore } from "@/lib/storage";
import type { WorkspaceStore } from "@/lib/storage/types";

export type ProcessOutcome = "sent" | "failed" | "suppressed" | "skipped" | "duplicate";
export type ProcessResult = { outcome: ProcessOutcome; jobId: number };

export type BatchCache = {
  settings?: WorkspaceSettings;
  domain?: Domain | null;
  relays?: RelayConfig[];
  campaigns: Map<number, Campaign | null>;
  contacts: Map<number, Contact | null>;
};

/** A campaign can force tracking on or off; otherwise the workspace setting decides. */
export function trackingEnabled(campaign: string | undefined, workspace: string): boolean {
  if (campaign === "never") return false;
  if (campaign === "always") return true;
  return workspace !== "disabled";
}

export function createBatchCache(): BatchCache {
  return { campaigns: new Map(), contacts: new Map() };
}

export type QueueEnv = Record<string, unknown> & {
  UNSUB_SECRET: string;
  DUMAH_DB?: D1Database;
};

/** A claim older than this is treated as a crashed send and retried. */
const STALE_CLAIM_MS = 10 * 60 * 1000;

export async function processOne(msg: SendQueueMessage, env: QueueEnv, cache: BatchCache = createBatchCache()): Promise<ProcessResult> {
  const store = await getStore(env);
  const job = await store.getSendJob(msg.jobId);

  if (job?.status === "cancelled") {
    await store.insertSendLog({
      campaignId: msg.campaignId,
      contactId: msg.contactId,
      jobId: msg.jobId,
      email: `contact-${msg.contactId}`,
      status: "skipped",
      error: "job cancelled",
    });
    return { outcome: "skipped", jobId: msg.jobId };
  }

  let retryOfFailure = false;
  const claimed = await store.claimSendLog({
    campaignId: msg.campaignId,
    contactId: msg.contactId,
    jobId: msg.jobId,
    email: `contact-${msg.contactId}`,
  });

  if (!claimed) {
    const existing = await store.getSendLog(msg.campaignId, msg.contactId, msg.jobId);
    retryOfFailure = existing?.status === "failed";
    if (existing?.status === "sent") return { outcome: "sent", jobId: msg.jobId };
    if (existing?.status === "suppressed") return { outcome: "suppressed", jobId: msg.jobId };
    if (existing?.status === "skipped") return { outcome: "skipped", jobId: msg.jobId };
    if (existing?.status === "pending") {
      // Another worker holds this claim. Re-sending here would double-send, so
      // report a duplicate and let the handler skip counting it.
      const ageMs = Date.now() - new Date(existing.updatedAt).getTime();
      if (!Number.isFinite(ageMs) || ageMs < STALE_CLAIM_MS) {
        return { outcome: "duplicate", jobId: msg.jobId };
      }
      // Stale claim: the previous attempt died. Fall through and retry.
    }
    // "failed" or a stale "pending" falls through to a fresh attempt.
  }

  const ctx = await loadContext(msg.campaignId, msg.contactId, store, cache);
  if (!ctx) {
    await store.completeSendLog({
      campaignId: msg.campaignId,
      contactId: msg.contactId,
      jobId: msg.jobId,
      email: `contact-${msg.contactId}`,
      status: "skipped",
      error: "context missing",
    });
    return { outcome: "skipped", jobId: msg.jobId };
  }

  const { campaign, contact, settings, domain, relays } = ctx;

  await store.completeSendLog({
    campaignId: msg.campaignId,
    contactId: msg.contactId,
    jobId: msg.jobId,
    email: contact.email,
    status: "pending",
  });

  const suppressed = await store.filterSuppressed([contact.email]);
  if (suppressed.length > 0) {
    await store.completeSendLog({
      campaignId: msg.campaignId,
      contactId: msg.contactId,
      jobId: msg.jobId,
      email: contact.email,
      status: "suppressed",
      error: "suppressed before send",
    });
    return { outcome: "suppressed", jobId: msg.jobId };
  }

  try {
    const unsubscribeToken = await mintUnsubscribeToken(campaign.id, contact.id, env.UNSUB_SECRET);
    const baseUrl = msg.baseUrl ?? (typeof env.APP_BASE_URL === "string" ? env.APP_BASE_URL : "");
    const result = await sendCampaignEmail(
      {
        campaign,
        contact,
        settings,
        workspaceId: String(settings.id),
        unsubscribeToken,
        baseUrl,
        tracking: trackingEnabled(campaign.tracking, settings.emailTracking) ? { secret: env.UNSUB_SECRET, opens: true, clicks: true } : undefined,
      },
      {
        relays,
        settings,
        domain,
        workspaceId: String(settings.id),
        env: env as Record<string, string>,
        spamGate: env.SPAM_GATE === "true",
      },
    );
    await store.completeSendLog({
      campaignId: msg.campaignId,
      contactId: msg.contactId,
      jobId: msg.jobId,
      email: contact.email,
      status: "sent",
      messageId: result.messageId,
      relayId: result.relayId,
      provider: result.provider,
    });
    // A delivered message ends any run of soft bounces.
    await store.resetSoftBounce(contact.email);
    return { outcome: "sent", jobId: msg.jobId };
  } catch (error) {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    const kind = classifySendError(message);

    // Only the first failure of a message counts. Queue retries of it must not be counted again.
    if (kind !== "other" && !retryOfFailure) {
      const outcome = await applyBounce(store, {
        provider: "send_error",
        email: contact.email,
        eventType: "bounce",
        bounceType: kind === "hard" ? "permanent" : "transient",
        smtpResponse: message.slice(0, 500),
      });
      if (outcome === "suppressed" || outcome === "soft_suppressed") {
        await store.completeSendLog({
          campaignId: msg.campaignId,
          contactId: msg.contactId,
          jobId: msg.jobId,
          email: contact.email,
          status: "suppressed",
          error: message.slice(0, 500),
        });
        return { outcome: "suppressed", jobId: msg.jobId };
      }
    }

    await store.completeSendLog({
      campaignId: msg.campaignId,
      contactId: msg.contactId,
      jobId: msg.jobId,
      email: contact.email,
      status: "failed",
      error: message.slice(0, 1000),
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
