import { AwsClient } from "aws4fetch";
import type { RelayConfig } from "@/lib/types";
import { composeMimeBytes, type LogicalMessage } from "../compose";

/**
 * Amazon SES over HTTPS (SigV4 signed with aws4fetch). Workers cannot open
 * port 25, so SES is reached through its API, not SMTP.
 */
export async function sendViaSes(msg: LogicalMessage, relay: RelayConfig, env: Record<string, string>): Promise<{ messageId: string }> {
  const accessKey = env[relay.authSecretRef];
  const secretKey = relay.secretRef ? env[relay.secretRef] : "";
  if (!accessKey || !secretKey) {
    throw new Error(`SES secret missing: check ${relay.authSecretRef} / ${relay.secretRef}`);
  }

  const mimeBytes = await composeMimeBytes(msg);
  const region = relay.region || "us-east-1";
  const aws = new AwsClient({ accessKeyId: accessKey, secretAccessKey: secretKey, region, service: "ses" });

  const response = await aws.fetch(`https://email.${region}.amazonaws.com/v2/email/outbound-emails`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      Content: { Raw: { Data: Buffer.from(mimeBytes).toString("base64") } },
      FromEmailAddress: `${msg.fromName} <${msg.fromAddress}>`,
      Destination: { ToAddresses: [msg.to] },
      ReplyToAddresses: [msg.replyTo],
      ...(relay.poolName ? { ConfigurationSetName: relay.poolName } : {}),
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`SES ${response.status}: ${detail.slice(0, 300)}`);
  }
  const json = (await response.json()) as { MessageId?: string };
  return { messageId: json.MessageId ?? msg.meta.messageId };
}
