import { AwsClient } from "aws4fetch";
import type { DnsRecord, RelayConfig } from "@/lib/types";

export type VerificationStatus = "verified" | "pending" | "failed";
export type VerificationResult = {
  status: VerificationStatus;
  records: DnsRecord[];
  /** The provider's own id for the domain (Postmark and Resend need it for later checks). */
  providerRef: string | null;
  detail: string;
};

type Env = Record<string, string | undefined>;

const dmarcRecommendation = (domain: string): DnsRecord => ({
  type: "TXT",
  name: `_dmarc.${domain}`,
  value: `v=DMARC1; p=none; rua=mailto:dmarc@${domain}`,
  purpose: "DMARC",
  status: "pending",
  optional: true,
});

const fail = async (label: string, response: Response) => new Error(`${label} ${response.status}: ${(await response.text()).slice(0, 300)}`);
const need = (env: Env, name: string | null | undefined, label: string) => {
  const value = name ? env[name] : undefined;
  if (!value) throw new Error(`${label} is not set. Add the secret named “${name ?? "?"}” to the Worker.`);
  return value;
};

// ---------------------------------------------------------------- Amazon SES
async function sesIdentity(domain: string, relay: RelayConfig, env: Env, create: boolean): Promise<VerificationResult> {
  const aws = new AwsClient({
    accessKeyId: need(env, relay.authSecretRef, "SES access key"),
    secretAccessKey: need(env, relay.secretRef, "SES secret key"),
    region: relay.region || "us-east-1",
    service: "ses",
  });
  const base = `https://email.${relay.region || "us-east-1"}.amazonaws.com/v2/email/identities`;
  const one = `${base}/${encodeURIComponent(domain)}`;

  let response = create
    ? await aws.fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ EmailIdentity: domain }) })
    : await aws.fetch(one);
  if (create && response.status === 400 && /AlreadyExists/i.test(await response.clone().text())) response = await aws.fetch(one);
  if (!response.ok) throw await fail("SES", response);

  const json = (await response.json()) as { VerifiedForSendingStatus?: boolean; DkimAttributes?: { Status?: string; Tokens?: string[] } };
  const dkimStatus = json.DkimAttributes?.Status;
  const verified = json.VerifiedForSendingStatus === true;
  const records: DnsRecord[] = (json.DkimAttributes?.Tokens ?? []).map((token) => ({
    type: "CNAME",
    name: `${token}._domainkey.${domain}`,
    value: `${token}.dkim.amazonses.com`,
    purpose: "DKIM",
    status: verified ? "verified" : dkimStatus === "FAILED" ? "failed" : "pending",
  }));
  records.push(dmarcRecommendation(domain));

  return {
    status: verified ? "verified" : dkimStatus === "FAILED" ? "failed" : "pending",
    records,
    providerRef: domain,
    detail: verified ? "Amazon SES confirmed the domain." : `Amazon SES reports DKIM ${dkimStatus ?? "pending"}. DNS changes can take up to 72 hours.`,
  };
}

// ------------------------------------------------------------------ Postmark
type PostmarkDomain = {
  ID: number;
  Name: string;
  DKIMVerified?: boolean;
  ReturnPathDomainVerified?: boolean;
  DKIMHost?: string;
  DKIMTextValue?: string;
  DKIMPendingHost?: string;
  DKIMPendingTextValue?: string;
  ReturnPathDomain?: string;
  ReturnPathDomainCNAMEValue?: string;
};

async function postmark(domain: string, relay: RelayConfig, env: Env, providerRef: string | null): Promise<VerificationResult> {
  const headers = {
    "X-Postmark-Account-Token": need(env, relay.secretRef, "Postmark account token (the relay's second secret)"),
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  const api = "https://api.postmarkapp.com";
  let id = providerRef;

  if (!id) {
    const created = await fetch(`${api}/domains`, { method: "POST", headers, body: JSON.stringify({ Name: domain, ReturnPathDomain: `pm-bounces.${domain}` }) });
    if (created.ok) {
      id = String(((await created.json()) as PostmarkDomain).ID);
    } else {
      const list = await fetch(`${api}/domains?count=500&offset=0`, { headers });
      if (!list.ok) throw await fail("Postmark", created);
      const found = ((await list.json()) as { Domains?: Array<{ ID: number; Name: string }> }).Domains?.find((entry) => entry.Name.toLowerCase() === domain);
      if (!found) throw await fail("Postmark", created);
      id = String(found.ID);
    }
  } else {
    // Ask Postmark to look at DNS again before reading the result.
    await fetch(`${api}/domains/${id}/verifyDkim`, { method: "PUT", headers }).catch(() => undefined);
    await fetch(`${api}/domains/${id}/verifyReturnPath`, { method: "PUT", headers }).catch(() => undefined);
  }

  const response = await fetch(`${api}/domains/${id}`, { headers });
  if (!response.ok) throw await fail("Postmark", response);
  const json = (await response.json()) as PostmarkDomain;

  const dkimHost = json.DKIMVerified ? json.DKIMHost : (json.DKIMPendingHost ?? json.DKIMHost);
  const dkimValue = json.DKIMVerified ? json.DKIMTextValue : (json.DKIMPendingTextValue ?? json.DKIMTextValue);
  const records: DnsRecord[] = [];
  if (dkimHost && dkimValue) records.push({ type: "TXT", name: dkimHost, value: dkimValue, purpose: "DKIM", status: json.DKIMVerified ? "verified" : "pending" });
  if (json.ReturnPathDomain && json.ReturnPathDomainCNAMEValue) {
    records.push({ type: "CNAME", name: json.ReturnPathDomain, value: json.ReturnPathDomainCNAMEValue, purpose: "RETURN_PATH", status: json.ReturnPathDomainVerified ? "verified" : "pending" });
  }
  records.push(dmarcRecommendation(domain));

  const verified = json.DKIMVerified === true && json.ReturnPathDomainVerified === true;
  return {
    status: verified ? "verified" : "pending",
    records,
    providerRef: id,
    detail: verified ? "Postmark confirmed DKIM and the return-path domain." : `Postmark is waiting for ${[!json.DKIMVerified && "DKIM", !json.ReturnPathDomainVerified && "the return-path CNAME"].filter(Boolean).join(" and ")}.`,
  };
}

// -------------------------------------------------------------------- Resend
type ResendRecord = { record?: string; name: string; type: string; value: string; priority?: number; status?: string };

async function resend(domain: string, relay: RelayConfig, env: Env, providerRef: string | null): Promise<VerificationResult> {
  const headers = { Authorization: `Bearer ${need(env, relay.authSecretRef, "Resend API key")}`, "Content-Type": "application/json" };
  const api = "https://api.resend.com";
  let id = providerRef;

  if (!id) {
    const created = await fetch(`${api}/domains`, { method: "POST", headers, body: JSON.stringify({ name: domain }) });
    if (created.ok) {
      id = ((await created.json()) as { id: string }).id;
    } else {
      const list = await fetch(`${api}/domains`, { headers });
      const found = list.ok ? ((await list.json()) as { data?: Array<{ id: string; name: string }> }).data?.find((entry) => entry.name.toLowerCase() === domain) : undefined;
      if (!found) throw new Error(`${(await fail("Resend", created)).message} (managing domains needs a full-access API key, not a sending-only key)`);
      id = found.id;
    }
  } else {
    await fetch(`${api}/domains/${id}/verify`, { method: "POST", headers }).catch(() => undefined);
  }

  const response = await fetch(`${api}/domains/${id}`, { headers });
  if (!response.ok) throw await fail("Resend", response);
  const json = (await response.json()) as { status?: string; records?: ResendRecord[] };

  const records: DnsRecord[] = (json.records ?? []).map((entry) => ({
    type: entry.type === "MX" ? "MX" : entry.type === "CNAME" ? "CNAME" : "TXT",
    name: entry.name.includes(domain) ? entry.name : `${entry.name}.${domain}`,
    value: entry.value,
    purpose: entry.record === "SPF" ? "SPF" : entry.record === "DKIM" ? "DKIM" : "OTHER",
    status: entry.status === "verified" ? "verified" : entry.status === "failed" ? "failed" : "pending",
    optional: entry.record === "Receiving",
    priority: entry.priority,
  }));
  records.push(dmarcRecommendation(domain));

  const status: VerificationStatus = json.status === "verified" ? "verified" : json.status === "failed" ? "failed" : "pending";
  return { status, records, providerRef: id, detail: status === "verified" ? "Resend confirmed the domain." : `Resend reports the domain as ${json.status ?? "pending"}.` };
}

// ------------------------------------------- DNS over HTTPS (own MTA / bridge)
async function lookupTxt(name: string): Promise<string[]> {
  const response = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`, { headers: { accept: "application/dns-json" } });
  if (!response.ok) throw new Error(`DNS lookup for ${name} failed (${response.status}).`);
  const json = (await response.json()) as { Answer?: Array<{ type: number; data: string }> };
  return (json.Answer ?? [])
    .filter((answer) => answer.type === 16)
    .map((answer) => {
      const data = answer.data.startsWith('"') && answer.data.endsWith('"') ? answer.data.slice(1, -1) : answer.data;
      return data.split('" "').join("");
    });
}

/** A server you run yourself has no provider API, so the DNS itself is the proof. */
async function ownServer(domain: string, selector: string): Promise<VerificationResult> {
  const [spf, dkim, dmarc] = await Promise.all([lookupTxt(domain), lookupTxt(`${selector}._domainkey.${domain}`), lookupTxt(`_dmarc.${domain}`)]);
  // "v=spf1 -all" says no server may send, and "p=" with nothing after it is a revoked key.
  // example.com publishes both on purpose, so neither counts as a working record.
  const hasSpf = spf.some((value) => {
    const normal = value.trim().toLowerCase().split(" ").filter(Boolean).join(" ");
    return normal.startsWith("v=spf1") && normal !== "v=spf1 -all";
  });
  const hasDkim = dkim.some((value) => {
    const key = value.split(";").map((tag) => tag.trim()).find((tag) => tag.toLowerCase().startsWith("p="));
    return Boolean(key && key.slice(2).trim().length > 0);
  });
  const hasDmarc = dmarc.some((value) => value.toLowerCase().startsWith("v=dmarc1"));

  const records: DnsRecord[] = [
    { type: "TXT", name: domain, value: "v=spf1 ip4:YOUR.SERVER.IP ~all", purpose: "SPF", status: hasSpf ? "verified" : "pending" },
    { type: "TXT", name: `${selector}._domainkey.${domain}`, value: "v=DKIM1; k=rsa; p=YOUR_PUBLIC_KEY", purpose: "DKIM", status: hasDkim ? "verified" : "pending" },
    { type: "TXT", name: `_dmarc.${domain}`, value: `v=DMARC1; p=none; rua=mailto:dmarc@${domain}`, purpose: "DMARC", status: hasDmarc ? "verified" : "pending" },
  ];
  const missing = [!hasSpf && "SPF", !hasDkim && "DKIM", !hasDmarc && "DMARC"].filter(Boolean);
  return {
    status: missing.length === 0 ? "verified" : "pending",
    records,
    providerRef: null,
    detail: missing.length === 0 ? "SPF, DKIM and DMARC records were found in DNS." : `Missing in DNS: ${missing.join(", ")}.`,
  };
}

/** Starts or re-checks verification with whichever provider the domain's relay uses. */
export async function verifyDomainWithRelay(
  domain: string,
  relay: RelayConfig,
  env: Env,
  options: { providerRef?: string | null; selector?: string | null } = {},
): Promise<VerificationResult> {
  const name = domain.toLowerCase();
  switch (relay.provider) {
    case "ses":
      return sesIdentity(name, relay, env, !options.providerRef);
    case "postmark":
      return postmark(name, relay, env, options.providerRef ?? null);
    case "resend":
      return resend(name, relay, env, options.providerRef ?? null);
    case "powermta":
      return ownServer(name, options.selector || "dumah");
  }
}
