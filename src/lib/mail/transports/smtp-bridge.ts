import type { RelayConfig } from "@/lib/types";
import { composeMimeBytes, type LogicalMessage } from "../compose";

/** Optional: POSTs raw MIME to a VPS bridge that owns the SMTP connection. */
export async function sendViaBridge(msg: LogicalMessage, relay: RelayConfig, env: Record<string, string | undefined>): Promise<{ messageId: string }> {
  const bearer = env[relay.authSecretRef];
  if (!bearer) throw new Error(`Bridge token missing: ${relay.authSecretRef}`);
  const mimeBytes = await composeMimeBytes(msg);
  const res = await fetch(relay.endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      mime: Buffer.from(mimeBytes).toString("base64"),
      envelope: { from: msg.envelopeFrom, to: msg.envelopeTo },
      poolName: relay.poolName ?? "pool-marketing",
    }),
  });
  if (!res.ok) throw new Error(`SMTP bridge ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as { messageId?: string };
  return { messageId: json.messageId ?? msg.meta.messageId };
}
