import type { RelayConfig } from "@/lib/types";
import type { LogicalMessage } from "../compose";

export async function sendViaResend(msg: LogicalMessage, relay: RelayConfig, env: Record<string, string | undefined>): Promise<{ messageId: string }> {
  const apiKey = env[relay.authSecretRef];
  if (!apiKey) throw new Error(`Resend key missing: ${relay.authSecretRef}`);
  const body = {
    from: `${msg.fromName} <${msg.fromAddress}>`,
    to: [msg.to],
    reply_to: msg.replyTo,
    subject: msg.subject,
    text: msg.text,
    html: msg.html,
    headers: msg.headers,
  };
  const res = await fetch(relay.endpoint || "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as { id: string };
  return { messageId: json.id };
}
