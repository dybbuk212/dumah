import type { Domain, RelayConfig, WorkspaceSettings } from "@/lib/types";
import { composeLogical, composeMimeBytes, type ComposeInput, type LogicalMessage } from "./compose";
import { resolveRelay } from "./relay";
import { scoreWithRspamd } from "./spam-score";
import { sendViaSes } from "./transports/ses";
import { sendViaPostmark } from "./transports/postmark";
import { sendViaResend } from "./transports/resend";
import { sendViaBridge } from "./transports/smtp-bridge";

export class SpamScoreError extends Error {
  constructor(public score: number, public rules: string[]) {
    super(`spam gate: score=${score.toFixed(1)}`);
  }
}

export type SendContext = {
  relays: RelayConfig[];
  settings: WorkspaceSettings;
  domain: Domain;
  workspaceId: string;
  env: Record<string, string | undefined>;
  spamGate?: boolean;
};

export type SendResult = { messageId: string; relayId: number; provider: string; reason: string };

export async function sendCampaignEmail(composeInput: Omit<ComposeInput, "domain">, ctx: SendContext): Promise<SendResult> {
  const msg: LogicalMessage = await composeLogical({ ...composeInput, domain: ctx.domain });
  const resolved = await resolveRelay(ctx.domain, composeInput.contact.email, ctx.relays, ctx.settings);
  if (ctx.spamGate || process.env.SPAM_GATE === "true") {
    const mime = await composeMimeBytes(msg);
    const scored = await scoreWithRspamd(mime);
    if (scored.score > Number(process.env.SPAM_THRESHOLD ?? "5.0")) throw new SpamScoreError(scored.score, scored.rules);
  }
  const relay = resolved.relay;
  let out: { messageId: string };
  switch (relay.provider) {
    case "ses":
      out = await sendViaSes(msg, relay, ctx.env);
      break;
    case "postmark":
      out = await sendViaPostmark(msg, relay, ctx.env);
      break;
    case "resend":
      out = await sendViaResend(msg, relay, ctx.env);
      break;
    case "powermta":
      if (relay.transport !== "smtp-bridge") throw new Error("PowerMTA requires transport=smtp-bridge (VPS)");
      out = await sendViaBridge(msg, relay, ctx.env);
      break;
    default:
      throw new Error(`Unsupported relay provider: ${String(relay.provider)}`);
  }
  return { messageId: out.messageId, relayId: relay.id, provider: relay.provider, reason: resolved.reason };
}
