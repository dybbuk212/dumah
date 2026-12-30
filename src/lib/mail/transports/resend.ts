import type { RelayConfig } from "@/lib/types";
import type { LogicalMessage } from "../compose";

export async function sendViaResend(msg: LogicalMessage, relay: RelayConfig, env: Record<string, string>): Promise<{ messageId: string }> {
  const apiKey = env[relay.authSecretRef];
  if (!apiKey) throw new Error(`Resend key missing: ${relay.authSecretRef}`);

  const response = await fetch(relay.endpoint || "https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: `${msg.fromName} <${msg.fromAddress}>`,
      to: [msg.to],
      reply_to: msg.replyTo,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      headers: msg.headers,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Resend ${response.status}: ${detail.slice(0, 300)}`);
  }
  const json = (await response.json()) as { id: string };
  return { messageId: json.id };
}
