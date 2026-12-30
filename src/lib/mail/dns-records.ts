import type { DnsRecord } from "@/lib/types";

export const DEFAULT_DKIM_SELECTOR = "dumah";

/**
 * The records a domain needs before anything can be sent from it, worked out
 * locally. No provider is involved, so a domain is never a dead end: you always
 * get something to add at your DNS host, and provider-specific values replace
 * these once a relay is verified.
 */
export function baselineDnsRecords(domain: string, selector = DEFAULT_DKIM_SELECTOR): DnsRecord[] {
  const name = domain.toLowerCase();
  return [
    {
      type: "TXT",
      name: name,
      value: "v=spf1 ip4:YOUR.SENDING.SERVER.IP ~all",
      purpose: "SPF",
      status: "pending",
      optional: false,
    },
    {
      type: "TXT",
      name: `${selector}._domainkey.${name}`,
      value: "v=DKIM1; k=rsa; p=YOUR_RSA_PUBLIC_KEY_FROM_YOUR_MAIL_SERVER",
      purpose: "DKIM",
      status: "pending",
      optional: false,
    },
    {
      type: "TXT",
      name: `_dmarc.${name}`,
      value: `v=DMARC1; p=none; rua=mailto:dmarc@${name}`,
      purpose: "DMARC",
      status: "pending",
      optional: false,
    },
    {
      type: "TXT",
      name: name,
      value: `v=DMARC1; p=none; rua=mailto:dmarc@${name}`,
      purpose: "OTHER",
      status: "pending",
      optional: true,
    },
  ];
}

/** DNSSEC is a zone setting at your registrar, not a record Dumah can create. */
export type DnssecGuidance = {
  title: string;
  steps: string[];
  detail: string;
};

export function dnssecGuidance(domain: string, registrar: string): DnssecGuidance {
  const name = domain.toLowerCase();
  return {
    title: "DNSSEC (recommended, not required for sending)",
    steps: [
      `Sign the zone for ${name} at your DNS host or registrar${registrar ? ` (${registrar})` : ""} — usually a single "Enable DNSSEC" switch.`,
      "Copy the DS record it shows you.",
      registrar
        ? `Paste that DS record into the DNSSEC / DNS settings at your registrar (${registrar}).`
        : "Paste that DS record at your domain registrar.",
      "Wait for the DS to appear at the parent zone, then re-run Verify.",
    ],
    detail:
      "DNSSEC signs your DNS answers so a fake SPF, DKIM or DMARC record cannot be injected between you and the recipient's server. It is published as a DS record at the parent zone, which is why it is a registrar step rather than a record here.",
  };
}
