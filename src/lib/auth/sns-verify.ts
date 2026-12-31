// Exact, allow-listed HTTPS origins for AWS SNS certificate/subscribe
// endpoints. Origin-level comparison (scheme + host + port) is the strongest
// sanitizer recognized by static analysis: any URL produced from these
// constants can only ever target one of these literal AWS hosts.
const SNS_ALLOWED_ORIGINS: ReadonlySet<string> = new Set([
  "https://sns.us-east-1.amazonaws.com",
  "https://us-west-2.sns.amazonaws.com",
]);

/**
 * Parses a URL and returns it only if its origin is exactly one of the
 * allow-listed AWS SNS origins. Comparing `URL.origin` (rather than matching
 * a regex over the raw string) defeats SSRF tricks such as userinfo segments
 * (`https://sns.us-east-1.amazonaws.com@evil.example/...`), suffix-subdomains
 * (`https://sns.us-east-1.amazonaws.com.evil.example/`), and non-HTTPS or
 * non-default-port URLs.
 */
export function parseSnsSigningCertUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  // `origin` excludes path, query, fragment and userinfo, and pins the port.
  if (!SNS_ALLOWED_ORIGINS.has(url.origin)) return null;
  return url;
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
  // cannot redirect the request to an attacker-controlled host.
  const certUrl = parseSnsSigningCertUrl(envelope.SigningCertURL);
  if (!certUrl) return false;

  const certificateResponse = await fetch(certUrl, { redirect: "error" });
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
