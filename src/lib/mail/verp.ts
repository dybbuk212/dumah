import { createHash } from "node:crypto";

/**
 * Variable Envelope Return Path. The hash lets a bounce webhook map a
 * returned message back to the campaign and contact it belonged to without
 * putting personal data in the address.
 */
export function buildVerpReturnPath(campaignId: string | number, contactEmail: string, sendingDomain: string): string {
  const hash = createHash("sha1").update(contactEmail.toLowerCase()).digest("hex").slice(0, 12);
  return `bounce+${campaignId}-${hash}@bounces.${sendingDomain}`;
}

export function buildUnsubscribeUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/$/, "")}/api/unsubscribe?t=${encodeURIComponent(token)}`;
}

export function buildUnsubscribeMailto(sendingDomain: string, token: string): string {
  return `mailto:unsub+${encodeURIComponent(token)}@${sendingDomain}`;
}
