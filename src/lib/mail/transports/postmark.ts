import type { RelayConfig } from "@/lib/types";
import type { LogicalMessage } from "../compose";

export async function sendViaPostmark(msg: LogicalMessage, relay: RelayConfig, env: Record<string, string | undefined>): Promise<{ messageId: string }> {
  const token = env[relay.authSecretRef];
  if (!token) throw new Error(`Postmark token missing: ${relay.authSecretRef}`);
  const body = {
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
  };
  const res = await fetch(relay.endpoint || "https://api.postmarkapp.com/email", {
    method: "POST",
    headers: { "X-Postmark-Server-Token": token, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Postmark ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as { MessageID: string };
  return { messageId: json.MessageID };
}
