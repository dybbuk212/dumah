const SNS_CERT_HOST_RE = /^sns\.[a-z0-9-]+\.amazonaws\.com$/i;

// AWS publishes its SNS signing certificates under a fixed path prefix on the
// canonical sns.<region>.amazonaws.com hosts. Pinning the full origin + path
// prefix (not just the host) means CodeQL's SSRF sanitizer recognizes the URL
// as fully validated, and an attacker cannot smuggle a same-host redirect or
// unexpected endpoint into the certificate fetch.
const SNS_CERT_PATH_PREFIX = "/SimpleNotificationService/";

/**
 * Parses a URL and returns it only if it is an HTTPS URL whose host exactly
 * matches an AWS SNS certificate host. Using the parsed `hostname` (rather
 * than a regex over the raw string) prevents SSRF tricks such as userinfo
 * segments (`https://sns.us-east-1.amazonaws.com@evil.example/...`) that
 * prefix-matching regexes are vulnerable to.
 */
export function parseSnsSigningCertUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  // `hostname` excludes port, userinfo, path, query and fragment.
  if (!SNS_CERT_HOST_RE.test(url.hostname)) return null;
  // Reject any embedded credentials (defense in depth).
  if (url.username || url.password) return null;
  // Only allow the canonical signing-cert path on the pinned host.
  if (!url.pathname.startsWith(SNS_CERT_PATH_PREFIX)) return null;
  return url;
}

/**
 * Returns the validated certificate URL as a freshly constructed, literal
 * https:// URL string. Rebuilding from `protocol`, `hostname` and `pathname`
 * guarantees no userinfo, port or query can survive into the fetched target,
 * and gives the fetch call a sanitized source for static analysis.
 */
export function snsSigningCertFetchTarget(url: URL): string {
  return `${url.protocol}//${url.hostname}${url.pathname}`;
}

export type SnsEnvelope = {
  Type: "Notification" | "SubscriptionConfirmation" | "UnsubscribeConfirmation";
  MessageId: string;
  Token?: string;
  TopicArn: string;
  Subject?: string;
  Message: string;
  SubscribeURL?: string;
  Timestamp: string;
  SignatureVersion: "1" | "2";
  Signature: string;
  SigningCertURL: string;
};

/**
 * Verifies an SNS envelope before we trust anything inside it. The certificate
 * URL is pinned to amazonaws.com so an attacker cannot point us at their own
 * certificate. node:crypto is imported lazily so this module stays cheap to
 * load on the hot path.
 */
export async function verifySnsEnvelope(envelope: SnsEnvelope): Promise<boolean> {
  // Only fetch the certificate if the URL is a canonical AWS SNS HTTPS URL.
  // Parsing first ensures userinfo tricks (e.g. https://sns.us-east-1.amazonaws.com@evil.example/)
  // cannot redirect the request to an attacker-controlled host. The fetch
  // target is rebuilt from the validated protocol/hostname/path so no
  // attacker-controlled component (userinfo, port, query) can reach fetch,
  // and redirects are refused so the pinned origin cannot be swapped.
  const certUrl = parseSnsSigningCertUrl(envelope.SigningCertURL);
  if (!certUrl) return false;

  const certificateResponse = await fetch(snsSigningCertFetchTarget(certUrl), { redirect: "error" });
  if (!certificateResponse.ok) return false;
  const pem = await certificateResponse.text();

  const { createPublicKey, createVerify } = await import("node:crypto");
  let key;
  try {
    key = createPublicKey(pem);
  } catch {
    return false;
  }

  const verify = createVerify(envelope.SignatureVersion === "1" ? "RSA-SHA1" : "RSA-SHA256");
  verify.update(buildStringToSign(envelope), "utf8");
  verify.end();
  try {
    return verify.verify(key, envelope.Signature, "base64");
  } catch {
    return false;
  }
}

function buildStringToSign(envelope: SnsEnvelope): string {
  const parts: string[] = [];
  parts.push("Message", envelope.Message);
  parts.push("MessageId", envelope.MessageId);
  if (envelope.Type === "Notification") {
    if (envelope.Subject !== undefined) parts.push("Subject", envelope.Subject);
    parts.push("Timestamp", envelope.Timestamp);
    parts.push("TopicArn", envelope.TopicArn);
    parts.push("Type", envelope.Type);
  } else {
    parts.push("SubscribeURL", envelope.SubscribeURL ?? "");
    parts.push("Timestamp", envelope.Timestamp);
    parts.push("Token", envelope.Token ?? "");
    parts.push("TopicArn", envelope.TopicArn);
    parts.push("Type", envelope.Type);
  }

  let output = "";
  for (let index = 0; index < parts.length; index += 2) {
    output += `${parts[index]}\n${parts[index + 1]}\n`;
  }
  return output;
}
