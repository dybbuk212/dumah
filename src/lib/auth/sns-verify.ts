const SNS_ARN_RE = /^arn:(aws|aws-us-gov|aws-cn):sns:([a-z0-9-]+-\d):\d{12}:[A-Za-z0-9_-]{1,256}$/;
const CERT_PATH_RE = /^\/SimpleNotificationService-([A-Za-z0-9_-]+)\.pem$/;
const MAX_CERT_BYTES = 64 * 1024;
const FETCH_TIMEOUT_MS = 5_000;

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

function snsHostForTopic(topicArn: string): string | null {
  const match = SNS_ARN_RE.exec(topicArn);
  if (!match) return null;
  const [, partition, region] = match;
  const suffix = partition === "aws-cn" ? "amazonaws.com.cn" : "amazonaws.com";
  return `sns.${region}.${suffix}`;
}

/**
 * Convert an AWS SNS hostname into a compile-time constant origin.
 * The switch deliberately returns literals rather than reusing a hostname
 * supplied by the webhook request, so untrusted input never selects a fetch host.
 */
function trustedSnsOrigin(hostname: string): string | null {
  switch (hostname) {
    case "sns.us-east-1.amazonaws.com": return "https://sns.us-east-1.amazonaws.com";
    case "sns.us-east-2.amazonaws.com": return "https://sns.us-east-2.amazonaws.com";
    case "sns.us-west-1.amazonaws.com": return "https://sns.us-west-1.amazonaws.com";
    case "sns.us-west-2.amazonaws.com": return "https://sns.us-west-2.amazonaws.com";
    case "sns.af-south-1.amazonaws.com": return "https://sns.af-south-1.amazonaws.com";
    case "sns.ap-east-1.amazonaws.com": return "https://sns.ap-east-1.amazonaws.com";
    case "sns.ap-east-2.amazonaws.com": return "https://sns.ap-east-2.amazonaws.com";
    case "sns.ap-northeast-1.amazonaws.com": return "https://sns.ap-northeast-1.amazonaws.com";
    case "sns.ap-northeast-2.amazonaws.com": return "https://sns.ap-northeast-2.amazonaws.com";
    case "sns.ap-northeast-3.amazonaws.com": return "https://sns.ap-northeast-3.amazonaws.com";
    case "sns.ap-south-1.amazonaws.com": return "https://sns.ap-south-1.amazonaws.com";
    case "sns.ap-south-2.amazonaws.com": return "https://sns.ap-south-2.amazonaws.com";
    case "sns.ap-southeast-1.amazonaws.com": return "https://sns.ap-southeast-1.amazonaws.com";
    case "sns.ap-southeast-2.amazonaws.com": return "https://sns.ap-southeast-2.amazonaws.com";
    case "sns.ap-southeast-3.amazonaws.com": return "https://sns.ap-southeast-3.amazonaws.com";
    case "sns.ap-southeast-4.amazonaws.com": return "https://sns.ap-southeast-4.amazonaws.com";
    case "sns.ap-southeast-5.amazonaws.com": return "https://sns.ap-southeast-5.amazonaws.com";
    case "sns.ap-southeast-7.amazonaws.com": return "https://sns.ap-southeast-7.amazonaws.com";
    case "sns.ca-central-1.amazonaws.com": return "https://sns.ca-central-1.amazonaws.com";
    case "sns.ca-west-1.amazonaws.com": return "https://sns.ca-west-1.amazonaws.com";
    case "sns.eu-central-1.amazonaws.com": return "https://sns.eu-central-1.amazonaws.com";
    case "sns.eu-central-2.amazonaws.com": return "https://sns.eu-central-2.amazonaws.com";
    case "sns.eu-north-1.amazonaws.com": return "https://sns.eu-north-1.amazonaws.com";
    case "sns.eu-south-1.amazonaws.com": return "https://sns.eu-south-1.amazonaws.com";
    case "sns.eu-south-2.amazonaws.com": return "https://sns.eu-south-2.amazonaws.com";
    case "sns.eu-west-1.amazonaws.com": return "https://sns.eu-west-1.amazonaws.com";
    case "sns.eu-west-2.amazonaws.com": return "https://sns.eu-west-2.amazonaws.com";
    case "sns.eu-west-3.amazonaws.com": return "https://sns.eu-west-3.amazonaws.com";
    case "sns.il-central-1.amazonaws.com": return "https://sns.il-central-1.amazonaws.com";
    case "sns.me-central-1.amazonaws.com": return "https://sns.me-central-1.amazonaws.com";
    case "sns.me-south-1.amazonaws.com": return "https://sns.me-south-1.amazonaws.com";
    case "sns.mx-central-1.amazonaws.com": return "https://sns.mx-central-1.amazonaws.com";
    case "sns.sa-east-1.amazonaws.com": return "https://sns.sa-east-1.amazonaws.com";
    case "sns.us-gov-east-1.amazonaws.com": return "https://sns.us-gov-east-1.amazonaws.com";
    case "sns.us-gov-west-1.amazonaws.com": return "https://sns.us-gov-west-1.amazonaws.com";
    case "sns.cn-north-1.amazonaws.com.cn": return "https://sns.cn-north-1.amazonaws.com.cn";
    case "sns.cn-northwest-1.amazonaws.com.cn": return "https://sns.cn-northwest-1.amazonaws.com.cn";
    default: return null;
  }
}

/** Validate the supplied certificate URL, then return a new URL with a literal AWS origin. */
export function parseSnsSigningCertUrl(raw: string, topicArn: string): URL | null {
  const expectedHost = snsHostForTopic(topicArn);
  if (!expectedHost || typeof raw !== "string" || raw.length > 2048) return null;
  try {
    const supplied = new URL(raw);
    if (supplied.protocol !== "https:" || supplied.hostname !== expectedHost || supplied.port !== "" ||
        supplied.username || supplied.password || supplied.search || supplied.hash) return null;
    const certMatch = CERT_PATH_RE.exec(supplied.pathname);
    const origin = trustedSnsOrigin(supplied.hostname);
    if (!certMatch || !origin) return null;
    return new URL(`/SimpleNotificationService-${certMatch[1]}.pem`, origin);
  } catch {
    return null;
  }
}

/** Validate the signed callback, then rebuild it on a compile-time constant AWS SNS origin. */
export function parseSnsSubscribeUrl(raw: string, envelope: SnsEnvelope): URL | null {
  const expectedHost = snsHostForTopic(envelope.TopicArn);
  if (!expectedHost || typeof raw !== "string" || raw.length > 4096 || !envelope.Token) return null;
  try {
    const supplied = new URL(raw);
    if (supplied.protocol !== "https:" || supplied.hostname !== expectedHost || supplied.port !== "" ||
        supplied.username || supplied.password || supplied.pathname !== "/" || supplied.hash) return null;
    const params = supplied.searchParams;
    if (params.get("Action") !== "ConfirmSubscription" || params.get("TopicArn") !== envelope.TopicArn ||
        params.get("Token") !== envelope.Token) return null;
    const origin = trustedSnsOrigin(supplied.hostname);
    if (!origin) return null;
    const trustedUrl = new URL("/", origin);
    trustedUrl.searchParams.set("Action", "ConfirmSubscription");
    trustedUrl.searchParams.set("TopicArn", envelope.TopicArn);
    trustedUrl.searchParams.set("Token", envelope.Token);
    return trustedUrl;
  } catch {
    return null;
  }
}

/** Verifies the SNS signature using a bounded request to a fixed, allowlisted AWS SNS origin. */
export async function verifySnsEnvelope(envelope: SnsEnvelope): Promise<boolean> {
  if (!envelope || !["Notification", "SubscriptionConfirmation", "UnsubscribeConfirmation"].includes(envelope.Type) ||
      !["1", "2"].includes(envelope.SignatureVersion) || typeof envelope.Signature !== "string" ||
      typeof envelope.Message !== "string" || typeof envelope.MessageId !== "string" || typeof envelope.Timestamp !== "string") return false;

  const certificateUrl = parseSnsSigningCertUrl(envelope.SigningCertURL, envelope.TopicArn);
  if (!certificateUrl) return false;

  let certificateResponse: Response;
  try {
    certificateResponse = await fetch(certificateUrl, {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { accept: "application/x-pem-file, text/plain" },
    });
  } catch {
    return false;
  }
  if (!certificateResponse.ok) {
    await certificateResponse.body?.cancel().catch(() => {});
    return false;
  }
  const declaredLength = Number(certificateResponse.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_CERT_BYTES) {
    await certificateResponse.body?.cancel().catch(() => {});
    return false;
  }
  if (!certificateResponse.body) return false;

  const reader = certificateResponse.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_CERT_BYTES) {
        await reader.cancel();
        return false;
      }
      chunks.push(value);
    }
  } catch {
    return false;
  }
  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const pem = new TextDecoder().decode(bytes);
  if (!pem.includes("-----BEGIN CERTIFICATE-----")) return false;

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
  for (let index = 0; index < parts.length; index += 2) output += `${parts[index]}\n${parts[index + 1]}\n`;
  return output;
}
