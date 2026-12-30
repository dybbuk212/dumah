import { createHash } from "node:crypto";

export function buildVerpReturnPath(campaignId: string | number, contactEmail: string, sendingDomain: string): string {
  const hash = createHash("sha1").update(contactEmail.toLowerCase()).digest("hex").slice(0, 12);
  return `bounce+${campaignId}-${hash}@bounces.${sendingDomain}`;
}

export function buildUnsubscribeUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/$/, "")}/unsubscribe?t=${encodeURIComponent(token)}`;
}

export function buildUnsubscribeMailto(sendingDomain: string, token: string): string {
  return `mailto:unsub+${encodeURIComponent(token)}@${sendingDomain}`;
}
