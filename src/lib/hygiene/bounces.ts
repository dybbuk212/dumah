import type { BounceEventInput, WorkspaceStore } from "@/lib/storage/types";
import type { Contact } from "@/lib/types";

export const SOFT_BOUNCE_LIMIT = 3;
export const SOFT_BOUNCE_WINDOW_DAYS = 30;
export const SOFT_SUPPRESSION_DAYS = 30;

export type SendErrorKind = "hard" | "soft" | "other";

/**
 * Decides whether a failed send was the recipient's fault.
 *
 * It looks only for SMTP reply codes with word boundaries and for phrases that
 * name the recipient. A provider outage ("SES 503"), a bad configuration
 * ("configuration set does not exist") or an id that happens to contain 550
 * must never suppress a real contact.
 */
export function classifySendError(message: string): SendErrorKind {
  if (/\b5\.\d{1,3}\.\d{1,3}\b|\b55[0-4]\b|user unknown|unknown user|no such user|mailbox not found|address rejected|recipient (address )?rejected|invalid recipient/i.test(message)) {
    return "hard";
  }
  if (/\b4\.\d{1,3}\.\d{1,3}\b|\b(421|450|451|452)\b|mailbox (is )?full|over quota|quota exceeded/i.test(message)) {
    return "soft";
  }
  return "other";
}

export type BounceOutcome = "suppressed" | "soft_counted" | "soft_suppressed" | "logged";

/** Which contact status a permanent suppression should show, if any. */
export function contactStatusForSuppression(reason: string, temporary: boolean): Contact["status"] | null {
  if (temporary) return null;
  if (reason === "unsubscribe") return "unsubscribed";
  if (reason === "hard_bounce") return "bounced";
  if (reason === "complaint") return "complained";
  return null;
}

/**
 * Logs a bounce or complaint, then decides what it means. The event is always
 * stored first, so there is an audit trail even when the address was already
 * suppressed.
 */
export async function applyBounce(store: WorkspaceStore, event: BounceEventInput, now: Date = new Date()): Promise<BounceOutcome> {
  const email = event.email.trim().toLowerCase();
  await store.recordBounceEvent({ ...event, email });

  if (event.eventType === "complaint") {
    await store.suppress({ email, reason: "complaint", source: event.provider, detail: (event.smtpResponse ?? "complaint").slice(0, 500) });
    return "suppressed";
  }

  if (event.bounceType === "permanent") {
    await store.suppress({ email, reason: "hard_bounce", source: event.provider, detail: (event.smtpResponse ?? event.bounceSubtype ?? "permanent bounce").slice(0, 500) });
    return "suppressed";
  }

  if (event.bounceType === "transient") {
    const count = await store.recordSoftBounce(email, SOFT_BOUNCE_WINDOW_DAYS);
    if (count >= SOFT_BOUNCE_LIMIT) {
      await store.suppress({
        email,
        reason: "hard_bounce",
        source: event.provider,
        detail: `${count} soft bounces within ${SOFT_BOUNCE_WINDOW_DAYS} days`,
        expiresAt: new Date(now.getTime() + SOFT_SUPPRESSION_DAYS * 86_400_000).toISOString(),
      });
      return "soft_suppressed";
    }
    return "soft_counted";
  }

  return "logged";
}
