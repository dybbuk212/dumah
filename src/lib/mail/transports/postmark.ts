import type { RelayConfig } from "@/lib/types";
import type { LogicalMessage } from "../compose";

export async function sendViaPostmark(msg: LogicalMessage, relay: RelayConfig, env: Record<string, string>): Promise<{ messageId: string }> {
  const token = env[relay.authSecretRef];
  if (!token) throw new Error(`Postmark token missing: ${relay.authSecretRef}`);

  const response = await fetch(relay.endpoint || "https://api.postmarkapp.com/email", {
    method: "POST",
    headers: {
      "X-Postmark-Server-Token": token,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      From: `${msg.fromName} <${msg.fromAddress}>`,
      To: msg.to,
      ReplyTo: msg.replyTo,
      Subject: msg.subject,
      TextBody: msg.text,
      HtmlBody: msg.html,
      MessageStream: relay.poolName || "outbound",
      Headers: Object.entries(msg.headers).map(([Name, Value]) => ({ Name, Value })),
      TrackOpens: true,
      TrackLinks: "HtmlAndText",
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Postmark ${response.status}: ${detail.slice(0, 300)}`);
  }
  const json = (await response.json()) as { MessageID: string };
  return { messageId: json.MessageID };
}
