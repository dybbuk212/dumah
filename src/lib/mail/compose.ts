import { convert } from "html-to-text";
import MailComposer from "nodemailer/lib/mail-composer";
import type { Campaign, Contact, Domain, WorkspaceSettings } from "@/lib/types";
import { applyTracking } from "./tracking";
import { buildUnsubscribeUrl, buildVerpReturnPath } from "./verp";

export type LogicalMessage = {
  fromName: string;
  fromAddress: string;
  replyTo: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string>;
  envelopeFrom: string;
  envelopeTo: string;
  meta: {
    messageId: string;
    feedbackId: string;
    unsubscribeUrl: string;
    verpReturnPath: string;
  };
};

export type ComposeInput = {
  campaign: Campaign;
  contact: Contact;
  settings: WorkspaceSettings;
  domain: Domain;
  workspaceId: string;
  unsubscribeToken: string;
  /** Public origin of the app. Required: unsubscribe and tracking links must point at this deployment. */
  baseUrl: string;
  tracking?: { secret: string; opens: boolean; clicks: boolean };
};

export async function composeLogical(input: ComposeInput): Promise<LogicalMessage> {
  const { campaign, contact, settings, domain, workspaceId, unsubscribeToken } = input;
  const sendingDomain = domain.domain;
  const baseUrl = input.baseUrl.trim();
  if (!baseUrl) throw new Error("APP_BASE_URL is not set, so unsubscribe links cannot be built.");
  const fromName = campaign.fromName || settings.fromName || "Dumah";
  const fromAddress = settings.fromEmail || `noreply@${sendingDomain}`;
  const replyTo = campaign.replyTo || settings.replyTo || `hello@${sendingDomain}`;
  const unsubscribeUrl = buildUnsubscribeUrl(baseUrl, unsubscribeToken);
  const verpReturnPath = buildVerpReturnPath(campaign.id, contact.email, sendingDomain);
  const timestamp = Date.now();
  const messageId = `<${campaign.id}.${contact.id}.${timestamp}@${sendingDomain}>`;
  const feedbackId = `${campaign.id}:${campaign.audience ?? "all"}:marketing:${workspaceId}`;
  const original = campaign.content;
  if (!original) throw new Error(`Campaign ${campaign.id} has no HTML content`);
  const tracking = input.tracking;
  const html =
    tracking && (tracking.opens || tracking.clicks)
      ? await applyTracking(original, { baseUrl, campaignId: campaign.id, contactId: contact.id, ...tracking })
      : original;

  const text = convert(original, {
    wordwrap: 76,
    selectors: [
      { selector: "a", options: { hideLinkHrefIfSameAsText: true } },
      { selector: "img", format: "skip" },
    ],
  });

  return {
    fromName,
    fromAddress,
    replyTo,
    to: contact.email,
    subject: campaign.subject || campaign.name,
    text,
    html,
    headers: {
      "Message-ID": messageId,
      "Feedback-ID": feedbackId,
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    envelopeFrom: verpReturnPath,
    envelopeTo: contact.email,
    meta: { messageId, feedbackId, unsubscribeUrl, verpReturnPath },
  };
}

/**
 * Escapes a display name for use inside a quoted RFC 5322 header value.
 * Backslashes and double quotes must both be escaped; escaping only quotes
 * (the previous behavior) allowed the escape character itself to "eat" the
 * closing quote (incomplete escaping), letting a crafted fromName break out
 * of the quoted string and inject arbitrary headers.
 */
export function escapeDisplayName(name: string): string {
  return name.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n]+/g, " ");
}

export async function composeMimeBytes(msg: LogicalMessage): Promise<Buffer> {
  const composer = new MailComposer({
    envelope: { from: msg.envelopeFrom, to: msg.envelopeTo },
    from: `"${escapeDisplayName(msg.fromName)}" <${msg.fromAddress}>`,
    to: msg.to,
    replyTo: msg.replyTo,
    subject: msg.subject,
    text: msg.text,
    html: msg.html,
    textEncoding: "quoted-printable",
    encoding: "utf-8",
    headers: msg.headers,
  });
  return composer.compile().build();
}
