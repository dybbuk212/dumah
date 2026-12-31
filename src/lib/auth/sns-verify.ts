const SNS_ARN_RE = /^arn:(aws|aws-us-gov|aws-cn):sns:([a-z0-9-]+-\d):\d{12}:[A-Za-z0-9_-]{1,256}$/;
const CERT_PATH_RE = /^\/SimpleNotificationService-[A-Za-z0-9_-]+\.pem$/;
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

/** Accept only the canonical HTTPS SNS certificate URL for this envelope's topic region. */
export function parseSnsSigningCertUrl(raw: string, topicArn: string): URL | null {
  const expectedHost = snsHostForTopic(topicArn);
  if (!expectedHost || typeof raw !== "string" || raw.length > 2048) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.hostname !== expectedHost || url.port !== "" ||
        url.username || url.password || url.search || url.hash || !CERT_PATH_RE.test(url.pathname)) return null;
    return url;
  } catch {
    return null;
  }
}

/** SNS confirmation URLs must target the same regional SNS endpoint and match the signed envelope. */
export function parseSnsSubscribeUrl(raw: string, envelope: SnsEnvelope): URL | null {
  const expectedHost = snsHostForTopic(envelope.TopicArn);
  if (!expectedHost || typeof raw !== "string" || raw.length > 4096) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.hostname !== expectedHost || url.port !== "" ||
        url.username || url.password || url.pathname !== "/" || url.hash) return null;
    const params = url.searchParams;
    if (params.get("Action") !== "ConfirmSubscription" || params.get("TopicArn") !== envelope.TopicArn ||
        !envelope.Token || params.get("Token") !== envelope.Token) return null;
    return url;
  } catch {
    return null;
  }
}

/** Verifies the SNS signature using a bounded request to the topic's regional AWS SNS certificate endpoint. */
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
  if (!certificateResponse.ok) return false;
  const declaredLength = Number(certificateResponse.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_CERT_BYTES) return false;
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
