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

export async function verifySnsEnvelope(env: SnsEnvelope): Promise<boolean> {
  if (!env?.SigningCertURL || !SNS_CERT_URL_RE.test(env.SigningCertURL)) return false;
  const certRes = await fetch(env.SigningCertURL);
  if (!certRes.ok) return false;
  const pem = await certRes.text();
  const fields = buildStringToSign(env);
  const { createPublicKey, createVerify } = await import("node:crypto");
  let key;
  try {
    key = createPublicKey(pem);
  } catch {
    return false;
  }
  const verify = createVerify("RSA-SHA256");
  verify.update(fields, "utf8");
  verify.end();
  try {
    return verify.verify(key, env.Signature, "base64");
  } catch {
    return false;
  }
}

function buildStringToSign(env: SnsEnvelope): string {
  const parts: string[] = [];
  parts.push("Message", env.Message);
  parts.push("MessageId", env.MessageId);
  if (env.Type === "Notification") {
    if (env.Subject !== undefined) parts.push("Subject", env.Subject);
    parts.push("Timestamp", env.Timestamp);
    parts.push("TopicArn", env.TopicArn);
    parts.push("Type", env.Type);
  } else {
    parts.push("SubscribeURL", env.SubscribeURL ?? "");
    parts.push("Timestamp", env.Timestamp);
    parts.push("Token", env.Token ?? "");
    parts.push("TopicArn", env.TopicArn);
    parts.push("Type", env.Type);
  }
  let out = "";
  for (let i = 0; i < parts.length; i += 2) out += `${parts[i]}\n${parts[i + 1]}\n`;
  return out;
}
