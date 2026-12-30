const SNS_CERT_URL_RE = /^https:\/\/sns\.[a-z0-9-]+\.amazonaws\.com\//;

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
  if (!SNS_CERT_URL_RE.test(envelope.SigningCertURL)) return false;

  const certificateResponse = await fetch(envelope.SigningCertURL);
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
