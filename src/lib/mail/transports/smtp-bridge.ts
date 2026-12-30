import type { RelayConfig } from "@/lib/types";
import { composeMimeBytes, type LogicalMessage } from "../compose";

/**
 * Optional bridge to a VPS that can reach port 25. Workers cannot open SMTP
 * sockets themselves, so the raw MIME is POSTed to the bridge over HTTPS and
 * the bridge hands it to the local MTA.
 */
export async function sendViaBridge(msg: LogicalMessage, relay: RelayConfig, env: Record<string, string>): Promise<{ messageId: string }> {
  const bearer = env[relay.authSecretRef];
  if (!bearer) throw new Error(`Bridge token missing: ${relay.authSecretRef}`);
  if (!relay.endpoint) throw new Error(`Bridge endpoint missing for relay ${relay.name}`);

  const mimeBytes = await composeMimeBytes(msg);
  const response = await fetch(relay.endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      mime: Buffer.from(mimeBytes).toString("base64"),
      envelope: { from: msg.envelopeFrom, to: msg.envelopeTo },
      poolName: relay.poolName ?? "pool-marketing",
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`SMTP bridge ${response.status}: ${detail.slice(0, 300)}`);
  }
  const json = (await response.json()) as { messageId?: string };
  return { messageId: json.messageId ?? msg.meta.messageId };
}
